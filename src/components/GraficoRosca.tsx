import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import { useTema } from '../tema';
import { Texto } from './Texto';
import { ValorAnimado } from './ValorAnimado';

const CirculoAnimado = Animated.createAnimatedComponent(Circle);

type Fatia = { valor: number; cor: string };

function FatiaAnimada(p: {
  progresso: SharedValue<number>;
  inicio: number; // fração 0..1 onde a fatia começa
  tamanho: number; // fração 0..1 do círculo
  cor: string;
  raio: number;
  centro: number;
  espessura: number;
}) {
  const circ = 2 * Math.PI * p.raio;
  const props = useAnimatedProps(() => {
    // cada fatia "cresce" no seu momento conforme o progresso geral avança
    const visivel = Math.max(0, Math.min(p.progresso.value - p.inicio, p.tamanho));
    const comprimento = Math.max(visivel * circ - 3, 0);
    return { strokeDasharray: [comprimento, circ], strokeDashoffset: -p.inicio * circ };
  });
  return (
    <CirculoAnimado
      cx={p.centro}
      cy={p.centro}
      r={p.raio}
      stroke={p.cor}
      strokeWidth={p.espessura}
      strokeLinecap="round"
      fill="none"
      animatedProps={props}
    />
  );
}

/** Gráfico de rosca que se desenha ao aparecer. */
export function GraficoRosca({ fatias, total, tamanho = 170 }: { fatias: Fatia[]; total: number; tamanho?: number }) {
  const { c } = useTema();
  const espessura = 16;
  const raio = (tamanho - espessura) / 2;
  const progresso = useSharedValue(0);
  const chave = fatias.map((f) => f.valor).join(',');

  useEffect(() => {
    progresso.value = 0;
    progresso.value = withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) });
  }, [chave, progresso]);

  let acumulado = 0;
  return (
    <View style={{ width: tamanho, height: tamanho }}>
      <Svg width={tamanho} height={tamanho}>
        <G rotation={-90} origin={`${tamanho / 2}, ${tamanho / 2}`}>
          <Circle cx={tamanho / 2} cy={tamanho / 2} r={raio} stroke={c.borda} strokeWidth={espessura} fill="none" />
          {total > 0 &&
            fatias.map((f, i) => {
              const tam = f.valor / total;
              const inicio = acumulado;
              acumulado += tam;
              return (
                <FatiaAnimada
                  key={i}
                  progresso={progresso}
                  inicio={inicio}
                  tamanho={tam}
                  cor={f.cor}
                  raio={raio}
                  centro={tamanho / 2}
                  espessura={espessura}
                />
              );
            })}
        </G>
      </Svg>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 28 }}
      >
        <Texto variante="legenda">Gastos</Texto>
        <ValorAnimado centavos={total} variante="subtitulo" />
      </View>
    </View>
  );
}
