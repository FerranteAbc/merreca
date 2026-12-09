import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Texto } from '../Texto';
import { Tocavel } from '../Tocavel';
import { mostrarToast } from '../Toast';
import { BarraProgresso, Card, EstadoVazio, Icone, IconeCirculo, ModalValor } from '../ui';
import { listarCaixinhas, movimentarCaixinha, previsaoCaixinha, type Caixinha } from '../../db/extras';
import { espaco, fonte, raio, useDinheiro, useTema } from '../../tema';
import { useFocoEDados } from '../../utils/recarregar';

/** Seção "Caixinhas" da aba Planejar: objetivos com meta e progresso. */
export function Caixinhas() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const [lista, setLista] = useState<Caixinha[]>([]);
  const [mov, setMov] = useState<{ cx: Caixinha; tipo: 'guardar' | 'retirar' } | null>(null);

  const carregar = useCallback(() => {
    listarCaixinhas(db).then(setLista);
  }, [db]);
  useFocoEDados(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  async function movimentar(centavos: number) {
    if (!mov) return;
    if (mov.tipo === 'retirar' && centavos > mov.cx.guardado_centavos) {
      mostrarToast('Não dá para retirar mais do que tem', 'erro');
      return;
    }
    await movimentarCaixinha(db, mov.cx.id, mov.tipo === 'guardar' ? centavos : -centavos);
    const novo = mov.cx.guardado_centavos + (mov.tipo === 'guardar' ? centavos : -centavos);
    mostrarToast(novo >= mov.cx.meta_centavos && mov.tipo === 'guardar' ? `Meta "${mov.cx.nome}" alcançada!` : mov.tipo === 'guardar' ? 'Guardado' : 'Retirado');
    setMov(null);
    carregar();
  }

  const totalGuardado = lista.reduce((s, x) => s + x.guardado_centavos, 0);

  return (
    <View>
      {lista.length > 0 && (
        <Card>
          <Texto variante="rotulo">Guardado nas caixinhas</Texto>
          <Texto variante="titulo" style={{ marginTop: 4 }}>
            {dinheiro(totalGuardado)}
          </Texto>
          <Texto variante="legenda" style={{ marginTop: 4 }}>
            As caixinhas são um controle: o dinheiro continua na conta onde você guardou.
          </Texto>
        </Card>
      )}

      {lista.length === 0 && (
        <EstadoVazio icone="piggy-bank-outline" titulo="Junte para um objetivo" texto="Crie uma caixinha para a viagem, a reserva de emergência ou aquele notebook novo." />
      )}

      {lista.map((cx, i) => {
        const prev = previsaoCaixinha(cx);
        const pct = Math.min(Math.round((cx.guardado_centavos / cx.meta_centavos) * 100), 100);
        let dica = '';
        if (prev.concluida) dica = 'Meta alcançada! 🎉';
        else if (prev.porMesNecessario) dica = `Guarde ${dinheiro(prev.porMesNecessario)}/mês para chegar no prazo`;
        else if (prev.mesesRitmo) dica = `No seu ritmo, chega lá em ${prev.mesesRitmo} ${prev.mesesRitmo === 1 ? 'mês' : 'meses'}`;
        else dica = `Faltam ${dinheiro(prev.falta)}`;
        return (
          <Animated.View key={cx.id} entering={FadeInDown.delay(i * 60).duration(300)}>
            <Tocavel escala={0.98} onPress={() => router.push({ pathname: '/caixinha', params: { id: String(cx.id) } })}>
              <Card style={cx.foto ? { paddingTop: 0, overflow: 'hidden' } : undefined}>
                {/* foto do objetivo no topo do cartão, com a % por cima */}
                {cx.foto && (
                  <View style={{ height: 140, marginHorizontal: -espaco.md, marginBottom: espaco.md }}>
                    <Image source={{ uri: cx.foto }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                    <LinearGradient colors={['transparent', 'rgba(0,0,0,0.65)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 80 }} />
                    <View style={{ position: 'absolute', left: espaco.md, right: espaco.md, bottom: 10, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                      <Texto variante="subtitulo" cor="#fff" numberOfLines={1} style={{ flex: 1 }}>
                        {cx.nome}
                      </Texto>
                      <Texto variante="titulo" cor="#fff">
                        {pct}%
                      </Texto>
                    </View>
                  </View>
                )}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
                  <IconeCirculo icone={cx.icone} cor={cx.cor} tamanho={46} suave />
                  <View style={{ flex: 1 }}>
                    <Texto variante="forte">{cx.nome}</Texto>
                    <Texto variante="legenda" style={{ marginTop: 2 }}>
                      {dinheiro(cx.guardado_centavos)} de {dinheiro(cx.meta_centavos)}
                    </Texto>
                  </View>
                  <Texto variante="subtitulo" cor={cx.cor}>
                    {pct}%
                  </Texto>
                </View>
                <View style={{ marginTop: 12 }}>
                  <BarraProgresso valor={cx.guardado_centavos} maximo={cx.meta_centavos} cor={cx.cor} altura={10} />
                </View>
                <Texto variante="legenda" cor={prev.concluida ? c.renda : c.textoSec} style={{ marginTop: 8 }}>
                  {dica}
                </Texto>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  <Tocavel vibrar onPress={() => setMov({ cx, tipo: 'guardar' })} style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: raio.total, backgroundColor: cx.cor + '26' }}>
                    <Icone nome="plus" size={16} color={cx.cor} />
                    <Texto variante="rotulo" cor={cx.cor} style={{ fontFamily: fonte.negrito }}>
                      Guardar
                    </Texto>
                  </Tocavel>
                  <Tocavel
                    vibrar
                    disabled={cx.guardado_centavos <= 0}
                    onPress={() => setMov({ cx, tipo: 'retirar' })}
                    style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: raio.total, backgroundColor: c.cardElevado, opacity: cx.guardado_centavos > 0 ? 1 : 0.4 }}
                  >
                    <Icone nome="minus" size={16} color={c.texto} />
                    <Texto variante="rotulo" cor={c.texto} style={{ fontFamily: fonte.negrito }}>
                      Retirar
                    </Texto>
                  </Tocavel>
                </View>
              </Card>
            </Tocavel>
          </Animated.View>
        );
      })}

      <Tocavel
        vibrar
        onPress={() => router.push('/caixinha')}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, borderRadius: raio.md + 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.textoSec }}
      >
        <Icone nome="plus" size={18} color={c.texto} />
        <Texto variante="forte">Nova caixinha</Texto>
      </Tocavel>

      <ModalValor
        visivel={!!mov}
        titulo={mov ? `${mov.tipo === 'guardar' ? 'Guardar em' : 'Retirar de'} ${mov.cx.nome}` : ''}
        sufixo=""
        textoSalvar={mov?.tipo === 'guardar' ? 'Guardar' : 'Retirar'}
        onSalvar={movimentar}
        onFechar={() => setMov(null)}
      />
    </View>
  );
}
