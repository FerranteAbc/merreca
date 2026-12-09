import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { EstadoVazio, IconeCirculo } from '../components/ui';
import { gerarAlertas, idsLidos, marcarLidos, type Alerta } from '../db/alertas';
import { useModo } from '../seguranca/modo';
import { espaco, fonte, raio, useTema } from '../tema';
import { formatarData } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';

import { comTransicao } from '../components/DepoisDaTransicao';
const ROTULO: Record<Alerta['tipo'], string> = {
  padrao: 'Fora do padrão',
  limite: 'Limite',
  fatura: 'Fatura',
  fixo: 'Gasto fixo',
  acesso: 'Segurança',
  banco: 'Banco',
  retro: 'Retrospectiva',
};

function TelaNotificacoes() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const { disfarce } = useModo();
  const insets = useSafeAreaInsets();
  const [alertas, setAlertas] = useState<Alerta[] | null>(null);
  const [novos, setNovos] = useState<Set<string>>(new Set());

  useFocoEDados(
    useCallback(() => {
      (async () => {
        const lista = await gerarAlertas(db, { disfarce });
        const lidos = await idsLidos(db);
        setNovos(new Set(lista.filter((a) => !lidos.has(a.id)).map((a) => a.id)));
        setAlertas(lista);
        // abrir a central conta como "visto"; a marquinha de novo fica até sair da tela
        await marcarLidos(db, lista.map((a) => a.id));
      })();
    }, [db, disfarce]),
  );

  if (!alertas) return <View style={{ flex: 1, backgroundColor: c.fundo }} />;
  if (alertas.length === 0)
    return (
      <View style={{ flex: 1, backgroundColor: c.fundo, padding: espaco.md }}>
        <EstadoVazio icone="bell-check-outline" titulo="Tudo tranquilo por aqui" texto="Avisos de gasto fora do padrão, limites, faturas e tentativas de desbloqueio aparecem aqui." />
      </View>
    );

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 40, gap: 10 }}>
      {alertas.map((a, i) => {
        const novo = novos.has(a.id);
        return (
          <Animated.View key={a.id} entering={FadeInDown.delay(Math.min(i, 10) * 40).duration(300)}>
            <Tocavel
              escala={0.98}
              disabled={!a.rota}
              onPress={() => a.rota && router.push(a.rota as never)}
              style={{ flexDirection: 'row', gap: 12, padding: espaco.md, borderRadius: raio.lg, backgroundColor: c.card, borderWidth: 1, borderColor: novo ? a.cor : c.borda }}
            >
              <IconeCirculo icone={a.icone} cor={a.cor} suave tamanho={42} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Texto variante="legenda" cor={a.cor} style={{ fontFamily: fonte.semi }}>
                    {ROTULO[a.tipo].toUpperCase()}
                  </Texto>
                  {novo && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.despesa }} />}
                  <Texto variante="legenda" style={{ marginLeft: 'auto' }}>
                    {formatarData(a.data)}
                  </Texto>
                </View>
                <Texto variante="forte" style={{ marginTop: 3 }}>
                  {a.titulo}
                </Texto>
                <Texto variante="rotulo" style={{ marginTop: 3, lineHeight: 19 }}>
                  {a.texto}
                </Texto>
              </View>
            </Tocavel>
          </Animated.View>
        );
      })}
    </ScrollView>
  );
}

export default comTransicao(TelaNotificacoes, { cabecalho: true });
