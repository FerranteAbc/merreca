import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { espaco, raio, useTema } from '../tema';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { Icone, IconeCirculo } from './ui';

export type Acao = { texto: string; icone?: string; onPress: () => void; perigo?: boolean };

/** Folha de confirmação que sobe de baixo, no visual do app (no lugar do Alert cinza do Android). */
export function Folha(p: {
  visivel: boolean;
  onFechar: () => void;
  icone: string;
  cor?: string;
  titulo: string;
  texto: string;
  topo?: ReactNode;
  principal: Acao;
  /** Mais botões entre o principal e o secundário (avisos com três opções). */
  outras?: Acao[];
  secundaria?: Acao;
}) {
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const cor = p.cor ?? c.destaque;
  return (
    <Modal visible={p.visivel} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={p.onFechar}>
      <Animated.View entering={FadeIn.duration(180)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }}>
        <Pressable style={{ flex: 1 }} onPress={p.onFechar} />
        <Animated.View
          entering={FadeInDown.duration(260)}
          style={{ backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: espaco.lg, paddingBottom: insets.bottom + espaco.lg }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.borda, marginBottom: espaco.lg }} />
          <View style={{ alignItems: 'center' }}>
            {p.topo ?? <IconeCirculo icone={p.icone} cor={cor} suave tamanho={64} />}
            <Texto variante="titulo" style={{ marginTop: espaco.md, textAlign: 'center' }}>
              {p.titulo}
            </Texto>
            {!!p.texto && (
              <Texto variante="corpo" cor={c.textoSec} style={{ marginTop: espaco.sm, textAlign: 'center', lineHeight: 22 }}>
                {p.texto}
              </Texto>
            )}
          </View>
          {[p.principal, ...(p.outras ?? []), p.secundaria].filter((a): a is Acao => !!a).map((a, i) => {
            const cheio = i === 0;
            const fundo = cheio ? (a.perigo ? c.despesa : c.destaque) : c.cardElevado;
            const corTexto = cheio ? (a.perigo ? '#fff' : c.sobreDestaque) : a.perigo ? c.despesa : c.texto;
            return (
              <Tocavel
                key={`${i}-${a.texto}`}
                vibrar
                onPress={a.onPress}
                style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 16, borderRadius: raio.total, backgroundColor: fundo, marginTop: i === 0 ? espaco.lg : espaco.sm }}
              >
                {a.icone && <Icone nome={a.icone} size={20} color={corTexto} />}
                <Texto variante="subtitulo" cor={corTexto} style={{ fontSize: 16 }}>
                  {a.texto}
                </Texto>
              </Tocavel>
            );
          })}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
