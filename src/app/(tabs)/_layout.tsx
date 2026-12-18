import { Redirect, router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { mostrarToast } from '../../components/Toast';
import { gerarRecorrentes } from '../../db/extras';
import { avisarForaDoPadrao, avisarLancamentosNoCelular, avisarParaConfirmar, pedirPermissao, reagendarAvisos, avisarFaturaPaga } from '../../utils/notificacoes';
import { sincronizarAgenda } from '../../utils/agendaCelular';
import { verificarConquistas } from '../../db/conquistas';
import { avaliarDesafios } from '../../db/desafios';
import { atualizarWidget } from '../../widget/tarefa';
import * as Notifications from 'expo-notifications';
import { avisarMudancaDeDados } from '../../utils/recarregar';
import { limparComprovantesOrfaos } from '../../utils/comprovante';
import { registrarFotoDoMes, resumoPatrimonio } from '../../db/patrimonio';
import { importarPendentes } from '../../db/importarNotificacoes';
import { LeitorNotificacoes } from '../../../modules/leitor-notificacoes';
import { definirAjuste, obterAjustes } from '../../db/banco';
import { useModo } from '../../seguranca/modo';
import { Tabs } from 'expo-router/tabs';
import { BarraAbas } from '../../components/BarraAbas';
import { useTema } from '../../tema';

// avisos já abertos (para não abrir a mesma tela de novo quando as abas remontam)
const respostasAbertas = new Set<string>();
let lancando = false;

export default function TabsLayout() {
  const { c, nome } = useTema();
  const db = useSQLiteContext();
  const { disfarce } = useModo();

  // ao abrir o app: lança os gastos fixos do dia e atualiza os lembretes
  // monta as outras abas em segundo plano logo depois da inicial: a troca de aba fica instantânea
  useEffect(() => {
    const t = setTimeout(() => {
      for (const rota of ['/transacoes', '/orcamentos', '/assistente'] as const) {
        try {
          router.prefetch(rota);
        } catch {
          // sem problema: a aba monta ao tocar
        }
      }
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!nome) return;
    const lancar = async () => {
      // abrir e voltar para o app rápido podia rodar duas importações juntas e lançar em dobro
      if (lancando) return;
      lancando = true;
      try {
        const n = await gerarRecorrentes(db);
        if (n > 0) mostrarToast(n === 1 ? '1 gasto fixo lançado' : `${n} gastos fixos lançados`);
        // compras lidas das notificações dos bancos (nunca no modo disfarce)
        const r = disfarce ? null : await importarPendentes(db).catch(() => null);
        const lidas = r?.feitos ?? [];
        if (r?.boletos.length) {
          mostrarToast(r.boletos.length === 1 ? `${r.boletos[0].titulo} anotado na Agenda` : `${r.boletos.length} boletos anotados na Agenda`);
          avisarParaConfirmar(db, r.boletos.map((b) => ({ descricao: b.titulo, valor: b.valor })));
        }
        if (r?.faturas.length) {
          mostrarToast(r.faturas.length === 1 ? `Pagamento da fatura do ${r.faturas[0].cartao} anotado` : `${r.faturas.length} pagamentos de fatura anotados`);
          avisarFaturaPaga(db, r.faturas);
        }
        // agenda do celular (Google Agenda): escreve vencimentos e lê boletos anotados lá
        const daAgenda = disfarce ? 0 : await sincronizarAgenda(db);
        if (daAgenda) mostrarToast(daAgenda === 1 ? '1 conta da sua agenda entrou na Agenda do app' : `${daAgenda} contas da sua agenda entraram no app`);
        if (lidas.length)
          mostrarToast(
            lidas.length === 1
              ? `${lidas[0].tipo === 'renda' ? 'Entrada' : 'Compra'} em ${lidas[0].descricao} registrada no ${lidas[0].conta ?? lidas[0].banco}`
              : `${lidas.length} lançamentos dos bancos adicionados`,
          );
        if (lidas.length) avisarLancamentosNoCelular(db, lidas);
        if (n > 0 || lidas.length || r?.boletos.length || r?.faturas.length || daAgenda) avisarMudancaDeDados();
        // conquistas novas: comemora e mostra os prêmios
        // desafio da semana: fecha o que terminou e comemora
        const fechados = await avaliarDesafios(db).catch(() => []);
        if (fechados[0]) mostrarToast(fechados[0].status === 'ganhou' ? 'Desafio da semana vencido! 🏆' : 'O desafio da semana não rolou. Bora outro?');
        // gasto fora do normal: avisa no celular uma vez por semana para cada coisa
        if (!disfarce) avisarForaDoPadrao(db).catch(() => {});
        const novas = await verificarConquistas(db).catch(() => []);
        if (novas.length) setTimeout(() => router.push({ pathname: '/conquistas', params: { nova: novas.map((x) => x.id).join(',') } }), 1600); // atualiza início, extrato e fatura na hora
      } catch {
        // tenta de novo na próxima vez que o app voltar para a frente
      } finally {
        lancando = false;
      }
    };
    lancar();
    reagendarAvisos(db);
    // pedidos únicos de permissão: primeiro os avisos do celular (janela do Android),
    // depois o convite para ler as notificações dos bancos (só no APK, fora do disfarce)
    obterAjustes(db).then(async (a) => {
      if (a.pediuAvisos !== '1') {
        await definirAjuste(db, 'pediuAvisos', '1');
        if (await pedirPermissao()) reagendarAvisos(db);
      }
      if (!disfarce && LeitorNotificacoes && !LeitorNotificacoes.temPermissao() && a.convidouLeitor !== '1') setTimeout(() => router.push('/permissao-leitor'), 900);
    });
    limparComprovantesOrfaos(db, disfarce).catch(() => {});
    // uma foto do patrimônio por mês, para o gráfico de evolução
    resumoPatrimonio(db).then((r) => (r.ativos || r.passivos ? registrarFotoDoMes(db, r.liquido) : undefined)).catch(() => {});
    // o app pode ficar aberto em segundo plano de um dia para o outro
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') lancar();
      // ao sair do app, o widget da tela inicial fica com os números de agora (nunca com os do disfarce)
      if (estado === 'background' && !disfarce) atualizarWidget(db);
    });
    // tocar no aviso (compra registrada, retrospectiva) abre a tela certa
    const abrir = (r: Notifications.NotificationResponse | null) => {
      // no disfarce, um aviso do banco real não abre nada (o id seria de outro banco)
      if (!r || disfarce || respostasAbertas.has(r.notification.request.identifier)) return;
      respostasAbertas.add(r.notification.request.identifier);
      const url = r.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
    };
    // app aberto a partir do aviso (estava fechado)
    Notifications.getLastNotificationResponseAsync().then(abrir).catch(() => {});
    const toque = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => {
      sub.remove();
      toque.remove();
    };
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
        // aba escondida "congela": não re-renderiza nem roda animações enquanto você está em outra
        freezeOnBlur: true,
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="transacoes" />
      <Tabs.Screen name="orcamentos" />
      <Tabs.Screen name="assistente" />
    </Tabs>
  );
}
