import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { listarTransacoesDoMes, type Transacao } from '../db/banco';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { dataISO } from '../utils/formato';
import { useFocoEDados } from '../utils/recarregar';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { hex6, IconeCirculo } from './ui';

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Intensidade de 0 a 4 em relação ao dia mais caro do mês (escala raiz para dias pequenos aparecerem). */
export function nivelDoDia(total: number, maior: number) {
  if (total <= 0 || maior <= 0) return 0;
  return Math.max(1, Math.ceil(Math.sqrt(total / maior) * 4));
}

/** Mapa do mês: quanto mais forte o quadrado, mais você gastou no dia. Toque num dia para ver o que foi. */
export function CalendarioGastos({ anoMes }: { anoMes: string }) {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [dia, setDia] = useState<string | null>(null);

  useFocoEDados(
    useCallback(() => {
      listarTransacoesDoMes(db, anoMes).then((t) => setTransacoes(t.filter((x) => x.tipo === 'despesa')));
      setDia(null);
    }, [db, anoMes]),
  );

  const [a, m] = anoMes.split('-').map(Number);
  const diasNoMes = new Date(a, m, 0).getDate();
  const primeiroDia = new Date(a, m - 1, 1).getDay();
  const hoje = dataISO(new Date());
  const porDia = new Map<string, number>();
  for (const t of transacoes) porDia.set(t.data, (porDia.get(t.data) ?? 0) + t.valor_centavos);
  const maior = Math.max(0, ...porDia.values());
  const base = hex6(c.despesa);
  const alfa = ['00', '40', '73', 'A6', 'FF'];

  const celulas: (string | null)[] = [...Array(primeiroDia).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => `${anoMes}-${String(i + 1).padStart(2, '0')}`)];
  while (celulas.length % 7) celulas.push(null);

  const doDia = dia ? transacoes.filter((t) => t.data === dia).sort((x, y) => y.valor_centavos - x.valor_centavos) : [];
  const diasComGasto = [...porDia.keys()].filter((d) => d <= hoje).length;
  const diasPassados = anoMes < hoje.slice(0, 7) ? diasNoMes : anoMes === hoje.slice(0, 7) ? Number(hoje.slice(8)) : 0;

  return (
    <View>
      <View style={{ flexDirection: 'row', marginBottom: 6 }}>
        {SEMANA.map((s, i) => (
          <Texto key={i} variante="legenda" style={{ flex: 1, textAlign: 'center' }}>
            {s}
          </Texto>
        ))}
      </View>
      {Array.from({ length: celulas.length / 7 }, (_, l) => (
        <View key={l} style={{ flexDirection: 'row', gap: 5, marginBottom: 5 }}>
          {celulas.slice(l * 7, l * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, aspectRatio: 1 }} />;
            const total = porDia.get(d) ?? 0;
            const nivel = nivelDoDia(total, maior);
            const ativo = d === dia;
            const futuro = d > hoje;
            return (
              <Tocavel
                key={d}
                escala={0.9}
                disabled={futuro}
                onPress={() => {
                  Haptics.selectionAsync();
                  setDia(ativo ? null : d);
                }}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  borderRadius: 9,
                  backgroundColor: nivel ? base + alfa[nivel] : c.cardElevado,
                  borderWidth: ativo || d === hoje ? 2 : 0,
                  borderColor: ativo ? c.texto : c.textoSec,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: futuro ? 0.35 : 1,
                }}
              >
                <Texto variante="legenda" cor={nivel >= 3 ? '#fff' : c.texto} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio, fontSize: 12 }}>
                  {Number(d.slice(8))}
                </Texto>
              </Tocavel>
            );
          })}
        </View>
      ))}

      {/* legenda */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
        <Texto variante="legenda" style={{ flex: 1 }}>
          {diasPassados ? `Gastou em ${diasComGasto} de ${diasPassados} dias` : ' '}
        </Texto>
        <Texto variante="legenda">menos</Texto>
        {alfa.map((x, i) => (
          <View key={i} style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: i ? base + x : c.cardElevado }} />
        ))}
        <Texto variante="legenda">mais</Texto>
      </View>

      {dia && (
        <Animated.View key={dia} entering={FadeIn.duration(220)} style={{ marginTop: espaco.md, padding: espaco.md, borderRadius: raio.md, backgroundColor: c.cardElevado }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Texto variante="forte" style={{ textTransform: 'capitalize' }}>
              {new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </Texto>
            <Texto variante="forte" cor={c.despesa}>
              {dinheiro(porDia.get(dia) ?? 0)}
            </Texto>
          </View>
          {doDia.length === 0 ? (
            <Texto variante="rotulo" style={{ marginTop: 6 }}>
              Nenhum gasto neste dia.
            </Texto>
          ) : (
            doDia.slice(0, 6).map((t, i) => (
              <Animated.View key={t.id} entering={FadeInDown.delay(i * 40).duration(240)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
                <IconeCirculo icone={t.servico_icone ?? t.categoria_icone} cor={t.servico_cor ?? t.categoria_cor} suave tamanho={32} />
                <Texto variante="rotulo" cor={c.texto} numberOfLines={1} style={{ flex: 1 }}>
                  {t.servico_nome ?? t.comentario ?? t.categoria_nome}
                </Texto>
                <Texto variante="rotulo" cor={c.texto}>
                  {dinheiro(t.valor_centavos)}
                </Texto>
              </Animated.View>
            ))
          )}
        </Animated.View>
      )}
    </View>
  );
}
