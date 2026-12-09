import { Redirect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { mostrarToast } from '../../components/Toast';
import { gerarRecorrentes } from '../../db/extras';
import { reagendarAvisos } from '../../utils/notificacoes';
import { avisarMudancaDeDados } from '../../utils/recarregar';
import { limparComprovantesOrfaos } from '../../utils/comprovante';
import { registrarFotoDoMes, resumoPatrimonio } from '../../db/patrimonio';
import { importarPendentes } from '../../db/importarNotificacoes';
import { useModo } from '../../seguranca/modo';
import { Tabs } from 'expo-router/tabs';
import { BarraAbas } from '../../components/BarraAbas';
import { useTema } from '../../tema';

export default function TabsLayout() {
  const { c, nome } = useTema();
  const db = useSQLiteContext();
  const { disfarce } = useModo();

  // ao abrir o app: lança os gastos fixos do dia e atualiza os lembretes
  useEffect(() => {
    if (!nome) return;
    const lancar = async () => {
      const n = await gerarRecorrentes(db);
      if (n > 0) mostrarToast(n === 1 ? '1 gasto fixo lançado' : `${n} gastos fixos lançados`);
      // compras lidas das notificações dos bancos (nunca no modo disfarce)
      const lidas = disfarce ? [] : await importarPendentes(db).catch(() => []);
      if (lidas.length)
        mostrarToast(
          lidas.length === 1
            ? `${lidas[0].tipo === 'renda' ? 'Entrada' : 'Compra'} do ${lidas[0].banco} lançada: ${lidas[0].descricao}`
            : `${lidas.length} lançamentos dos bancos adicionados`,
        );
      if (n > 0 || lidas.length) avisarMudancaDeDados(); // atualiza início, extrato e fatura na hora
    };
    lancar();
    reagendarAvisos(db);
    if (!disfarce) limparComprovantesOrfaos(db).catch(() => {});
    // uma foto do patrimônio por mês, para o gráfico de evolução
    resumoPatrimonio(db).then((r) => (r.ativos || r.passivos ? registrarFotoDoMes(db, r.liquido) : undefined)).catch(() => {});
    // o app pode ficar aberto em segundo plano de um dia para o outro
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') lancar();
    });
    return () => sub.remove();
  }, [db, nome, disfarce]);

  // Primeira vez abrindo o app: vai para a tela de boas-vindas
  if (!nome) return <Redirect href="/boas-vindas" />;

  return (
    <Tabs
      tabBar={(props) => <BarraAbas {...props} />}
      screenOptions={{
        headerShown: false, // cada aba desenha seu próprio cabeçalho grande
        sceneStyle: { backgroundColor: c.fundo },
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="transacoes" />
      <Tabs.Screen name="orcamentos" />
      <Tabs.Screen name="assistente" />
    </Tabs>
  );
}
