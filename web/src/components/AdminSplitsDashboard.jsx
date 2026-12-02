import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function AdminSplitsDashboard() {
  const [stats, setStats] = useState(null);
  const [partners, setPartners] = useState([]);
  const [splits, setSplits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('30'); // dias

  useEffect(() => {
    loadDashboard();
  }, [period]);

  async function loadDashboard() {
    try {
      setLoading(true);

      // Carregar estatísticas
      const { data: statsData } = await supabase.rpc('get_split_stats', {
        p_start_date: new Date(Date.now() - period * 24 * 60 * 60 * 1000).toISOString(),
        p_end_date: new Date().toISOString(),
      });
      setStats(statsData?.[0]);

      // Carregar sócios
      const { data: partnersData } = await supabase
        .from('payment_partners')
        .select('*')
        .eq('active', true);
      setPartners(partnersData || []);

      // Carregar divisões recentes
      const { data: splitsData } = await supabase
        .from('payment_splits')
        .select('*, order:order_id(id,user_id,total_cents), partner1:partner_1_id(name,email), partner2:partner_2_id(name,email)')
        .order('created_at', { ascending: false })
        .limit(20);
      setSplits(splitsData || []);
    } catch (error) {
      console.error('Erro ao carregar dashboard:', error);
    } finally {
      setLoading(false);
    }
  }

  async function triggerTransfers() {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mp-transfer-splits`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            'Content-Type': 'application/json',
          },
        }
      );
      const result = await response.json();
      alert(`Processadas ${result.succeeded} transferências com sucesso!`);
      loadDashboard();
    } catch (error) {
      console.error('Erro ao processar transferências:', error);
      alert('Erro ao processar transferências');
    }
  }

  async function getPartnerStats(partnerId) {
    const { data } = await supabase.rpc('get_partner_stats', {
      p_partner_id: partnerId,
      p_start_date: new Date(Date.now() - period * 24 * 60 * 60 * 1000).toISOString(),
      p_end_date: new Date().toISOString(),
    });
    return data?.[0];
  }

  if (loading) {
    return <div className="p-4 text-center">Carregando...</div>;
  }

  return (
    <div className="p-6 bg-gray-50 rounded-lg">
      <h2 className="text-2xl font-bold mb-6">💰 Dashboard de Divisão de Pagamentos</h2>

      {/* Período e ações */}
      <div className="flex gap-4 mb-6">
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="px-4 py-2 border rounded"
        >
          <option value="7">Últimos 7 dias</option>
          <option value="30">Últimos 30 dias</option>
          <option value="90">Últimos 90 dias</option>
        </select>
        <button
          onClick={triggerTransfers}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          🔄 Processar Transferências Pendentes
        </button>
      </div>

      {/* Estatísticas gerais */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white p-4 rounded shadow">
            <div className="text-gray-600 text-sm">Total de Pagamentos</div>
            <div className="text-3xl font-bold">{stats.total_payments}</div>
          </div>
          <div className="bg-white p-4 rounded shadow">
            <div className="text-gray-600 text-sm">Total Recebido</div>
            <div className="text-3xl font-bold">
              R$ {(stats.total_amount_cents / 100).toFixed(2)}
            </div>
          </div>
          <div className="bg-white p-4 rounded shadow">
            <div className="text-gray-600 text-sm">Taxa de Sucesso</div>
            <div className="text-3xl font-bold text-green-600">
              {stats.success_rate}%
            </div>
          </div>
        </div>
      )}

      {/* Sócios */}
      <div className="mb-6">
        <h3 className="text-xl font-semibold mb-4">👥 Sócios</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {partners.map((partner) => (
            <div key={partner.id} className="bg-white p-4 rounded shadow">
              <div className="font-semibold">{partner.name}</div>
              <div className="text-sm text-gray-600">{partner.email}</div>
              <div className="text-sm mt-2">
                <span className="text-gray-600">Percentual: </span>
                <span className="font-semibold">{partner.percentage}%</span>
              </div>
              {partner.pix_key && (
                <div className="text-sm mt-1">
                  <span className="text-gray-600">PIX: </span>
                  <span className="text-xs font-mono">{partner.pix_key}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Divisões recentes */}
      <div>
        <h3 className="text-xl font-semibold mb-4">📊 Divisões Recentes</h3>
        <div className="bg-white rounded shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-100 border-b">
                <th className="px-4 py-2 text-left">Pedido</th>
                <th className="px-4 py-2 text-left">Total</th>
                <th className="px-4 py-2 text-left">Sócio 1</th>
                <th className="px-4 py-2 text-left">Status 1</th>
                <th className="px-4 py-2 text-left">Sócio 2</th>
                <th className="px-4 py-2 text-left">Status 2</th>
              </tr>
            </thead>
            <tbody>
              {splits.map((split) => (
                <tr key={split.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-2 font-mono text-xs">
                    {split.order_id.id.slice(0, 8)}...
                  </td>
                  <td className="px-4 py-2">
                    R$ {(split.total_cents / 100).toFixed(2)}
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {split.partner1.name}
                    <br />
                    <span className="text-gray-600">
                      R$ {(split.partner_1_cents / 100).toFixed(2)}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge status={split.partner_1_transfer_status} />
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {split.partner2.name}
                    <br />
                    <span className="text-gray-600">
                      R$ {(split.partner_2_cents / 100).toFixed(2)}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge status={split.partner_2_transfer_status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Status de transferências */}
      {stats && (
        <div className="mt-6 p-4 bg-blue-50 rounded">
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-gray-600">Transferências Pendentes: </span>
              <span className="font-bold text-orange-600">{stats.pending_transfers}</span>
            </div>
            <div>
              <span className="text-gray-600">Falhadas: </span>
              <span className="font-bold text-red-600">{stats.failed_transfers}</span>
            </div>
            <div>
              <span className="text-gray-600">Valor em Espera: </span>
              <span className="font-bold">
                R$ {((stats.total_amount_cents - stats.total_transferred_cents) / 100).toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  const colors = {
    pending: 'bg-yellow-100 text-yellow-800',
    completed: 'bg-green-100 text-green-800',
    failed: 'bg-red-100 text-red-800',
  };

  const labels = {
    pending: '⏳ Pendente',
    completed: '✅ Concluído',
    failed: '❌ Falhou',
  };

  return (
    <span className={`px-2 py-1 rounded text-xs font-semibold ${colors[status] || colors.pending}`}>
      {labels[status] || status}
    </span>
  );
}
