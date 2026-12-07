import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOutUp, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { espaco, fonte, raio, useTema } from '../tema';
import { Icone } from './ui';
import { Texto } from './Texto';

type Mensagem = { id: number; texto: string; tipo: 'sucesso' | 'erro' };
let ouvinte: ((m: Mensagem) => void) | null = null;

/** Mostra uma notificação rápida no topo. Pode ser chamada de qualquer tela. */
export function mostrarToast(texto: string, tipo: Mensagem['tipo'] = 'sucesso') {
  if (tipo === 'sucesso') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  ouvinte?.({ id: Date.now(), texto, tipo });
}

/** Fica uma vez no layout raiz. */
export function ToastHost() {
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<Mensagem | null>(null);

  useEffect(() => {
    ouvinte = setMsg;
    return () => {
      ouvinte = null;
    };
  }, []);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(t);
  }, [msg]);

  if (!msg) return null;
  const cor = msg.tipo === 'sucesso' ? c.renda : c.despesa;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center' }]}>
      <Animated.View
        key={msg.id}
        entering={FadeInUp.duration(320)}
        exiting={FadeOutUp.duration(200)}
        style={[estilos.caixa, { top: insets.top + espaco.sm, backgroundColor: c.cardElevado, borderColor: c.borda }]}
      >
        <View style={[estilos.icone, { backgroundColor: cor }]}>
          <Icone nome={msg.tipo === 'sucesso' ? 'check' : 'alert'} size={16} color="#fff" />
        </View>
        <Texto variante="forte" style={{ fontFamily: fonte.semi }}>
          {msg.texto}
        </Texto>
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: raio.total,
    borderWidth: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  icone: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
