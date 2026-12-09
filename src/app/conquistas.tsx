import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { BotaoCirculo, Icone } from '../components/ui';
import { calcularProgresso, CONQUISTAS, dadosDasConquistas, type Premio, type ProgressoConquista } from '../db/conquistas';
import { espaco, fonte, raio, useTema, type Acento } from '../tema';
import { obterFundo } from '../tema/fundos';
import { obterMoldura } from '../tema/molduras';
import { useConquistas } from '../utils/useConquistas';
import { useFocoEDados } from '../utils/recarregar';

import { comTransicao } from '../components/DepoisDaTransicao';
/** Conquistas e os prêmios que cada uma libera (molduras, fundos e cores). */
function TelaConquistas() {
  const db = useSQLiteContext();
  const { c, setMoldura, setFundoInicio, setAcento, moldura, fundoInicio, acento } = useTema();
  const insets = useSafeAreaInsets();
  const { nova } = useLocalSearchParams<{ nova?: string }>();
  const { ganhas, testador, liberado } = useConquistas();
  const [progresso, setProgresso] = useState<ProgressoConquista[]>([]);

  useFocoEDados(
    useCallback(() => {
      dadosDasConquistas(db).then((d) => setProgresso(calcularProgresso(d)));
    }, [db]),
  );

  const novas = (nova ?? '').split(',').filter(Boolean);
  const totalGanhas = CONQUISTAS.filter((x) => ganhas[x.id]).length;

  function usar(p: Premio) {
    if (!liberado(p.tipo, p.id)) return;
    if (p.tipo === 'moldura') setMoldura(p.id);
    if (p.tipo === 'fundo') setFundoInicio(p.id);
    if (p.tipo === 'acento') setAcento(p.id as Acento);
    mostrarToast(`${p.nome} aplicado`);
  }
  const emUso = (p: Premio) => (p.tipo === 'moldura' ? moldura === p.id : p.tipo === 'fundo' ? fundoInicio === p.id : acento === p.id);

  const amostra = (p: Premio) => {
    const cores = p.tipo === 'moldura' ? obterMoldura(p.id).cores : p.tipo === 'fundo' ? (obterFundo(p.id)?.cores ?? ['#333', '#111']) : null;
    if (cores && cores.length > 1)
      return <LinearGradient colors={cores as [string, string, ...string[]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 22, height: 22, borderRadius: p.tipo === 'moldura' ? 11 : 6 }} />;
    return <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: p.id === 'rubi' ? '#E11D48' : '#10B981' }} />;
  };

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />

      <View style={{ alignItems: 'center', marginTop: espaco.md }}>
        <Animated.View entering={ZoomIn.duration(380)}>
          <Avatar tamanho={96} />
        </Animated.View>
        <Texto variante="destaque" style={{ fontSize: 34, marginTop: espaco.md }}>
          Conquistas
        </Texto>
        <Texto variante="rotulo" style={{ marginTop: 4, textAlign: 'center' }}>
          {testador ? 'Modo testador: todos os prêmios liberados' : `${totalGanhas} de ${CONQUISTAS.length} · cuide do dinheiro e ganhe molduras, fundos e cores`}
        </Texto>
      </View>

      {novas.length > 0 && (
        <Animated.View entering={FadeIn.duration(400)} style={{ marginTop: espaco.lg, borderRadius: raio.lg, overflow: 'hidden' }}>
          <LinearGradient colors={['#F5C542', '#FF7A1A', '#E11D48']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: espaco.md, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Texto style={{ fontSize: 34 }}>🎉</Texto>
            <View style={{ flex: 1 }}>
              <Texto variante="subtitulo" cor="#fff">
                {novas.length === 1 ? 'Conquista desbloqueada!' : `${novas.length} conquistas desbloqueadas!`}
              </Texto>
              <Texto variante="legenda" cor="rgba(255,255,255,0.9)">
                Toque em um prêmio abaixo para usar.
              </Texto>
            </View>
          </LinearGradient>
        </Animated.View>
      )}

      {CONQUISTAS.map((cq, i) => {
        const p = progresso.find((x) => x.id === cq.id);
        const ganha = !!ganhas[cq.id];
        const destaque = novas.includes(cq.id);
        const pct = p ? p.atual / p.meta : 0;
        return (
          <Animated.View key={cq.id} entering={FadeInDown.delay(60 + i * 45).duration(300)}>
            <View style={{ marginTop: espaco.sm, backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, borderWidth: destaque ? 2 : 1, borderColor: destaque ? '#F5C542' : ganha ? cq.cor + '66' : c.borda }}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <View style={{ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: ganha ? cq.cor : c.fundo }}>
                  <Icone nome={ganha ? cq.icone : 'lock-outline'} size={24} color={ganha ? '#fff' : c.textoSec} />
                </View>
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">{cq.titulo}</Texto>
                  <Texto variante="legenda">{cq.descricao}</Texto>
                </View>
                {ganha && <Icone nome="check-decagram" size={22} color={cq.cor} />}
              </View>

              {!ganha && p && (
                <View style={{ marginTop: 10 }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: c.borda, overflow: 'hidden' }}>
                    <View style={{ height: 6, width: `${pct * 100}%`, backgroundColor: cq.cor, borderRadius: 3 }} />
                  </View>
                  <Texto variante="legenda" style={{ marginTop: 4 }}>
                    {p.meta > 1 ? `${p.atual} de ${p.meta}` : 'Ainda não'}
                    {cq.id.startsWith('nota') || cq.id === 'serie-3' || cq.id === 'lenda' || cq.id === 'sobra-3' || cq.id === 'limites' ? ' · conta quando o mês fecha' : ''}
                  </Texto>
                </View>
              )}
              {ganha && (
                <Texto variante="legenda" cor={cq.cor} style={{ marginTop: 6, fontFamily: fonte.negrito }}>
                  Desbloqueada em {ganhas[cq.id].split('-').reverse().join('/')}
                </Texto>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                {cq.premios.map((pr) => {
                  const livre = liberado(pr.tipo, pr.id);
                  const usando = emUso(pr);
                  return (
                    <Tocavel
                      key={pr.tipo + pr.id}
                      vibrar={livre}
                      onPress={() => (livre ? usar(pr) : mostrarToast(`Complete "${cq.titulo}" para liberar`))}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingLeft: 7, paddingRight: 12, borderRadius: raio.total, backgroundColor: c.fundo, borderWidth: 1.5, borderColor: usando ? c.destaque : 'transparent', opacity: livre ? 1 : 0.55 }}
                    >
                      {amostra(pr)}
                      <Texto variante="legenda" cor={c.texto} style={{ fontFamily: fonte.medio }}>
                        {pr.nome}
                      </Texto>
                      <Icone nome={usando ? 'check' : livre ? 'gesture-tap' : 'lock'} size={14} color={usando ? c.destaque : c.textoSec} />
                    </Tocavel>
                  );
                })}
              </View>
            </View>
          </Animated.View>
        );
      })}
    </ScrollView>
  );
}

export default comTransicao(TelaConquistas);
