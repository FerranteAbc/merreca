import { Redirect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { mostrarToast } from '../../components/Toast';
import { gerarRecorrentes } from '../../db/extras';
import { reagendarAvisos } from '../../utils/notificacoes';
import { Tabs } from 'expo-router/tabs';
import { BarraAbas } from '../../components/BarraAbas';
import { useTema } from '../../tema';

export default function TabsLayout() {
  const { c, nome } = useTema();
  const db = useSQLiteContext();

  // ao abrir o app: lança os gastos fixos do dia e atualiza os lembretes
  useEffect(() => {
    if (!nome) return;
    gerarRecorrentes(db).then((n) => {
      if (n > 0) mostrarToast(n === 1 ? '1 gasto fixo lançado' : `${n} gastos fixos lançados`);
    });
    reagendarAvisos(db);
  }, [db, nome]);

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
