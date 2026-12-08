import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop } from 'react-native-svg';
import { useTema } from '../tema';
import { Texto } from './Texto';

/** Linha com área preenchida embaixo. Os rótulos (opcionais) aparecem embaixo de cada ponto. */
export function GraficoLinha({ valores, rotulos, cor, altura = 120, marcarUltimo = true }: { valores: number[]; rotulos?: string[]; cor: string; altura?: number; marcarUltimo?: boolean }) {
  const { c } = useTema();
  const [largura, setLargura] = useState(0);
  const pad = 8;
  const min = Math.min(0, ...valores);
  const max = Math.max(1, ...valores);
  const passo = valores.length > 1 ? (largura - pad * 2) / (valores.length - 1) : 0;
  const y = (v: number) => pad + (altura - pad * 2) * (1 - (v - min) / (max - min || 1));
  const pts = valores.map((v, i) => ({ x: pad + i * passo, y: y(v) }));
  const linha = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
  const area = pts.length ? `${linha} L${pts[pts.length - 1].x},${altura} L${pts[0].x},${altura} Z` : '';
  const id = `g${cor.replace('#', '')}`;

  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {largura > 0 && valores.length > 1 ? (
        <Svg width={largura} height={altura}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={cor} stopOpacity={0.35} />
              <Stop offset="1" stopColor={cor} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {min < 0 && <Line x1={0} x2={largura} y1={y(0)} y2={y(0)} stroke={c.borda} strokeDasharray="4 6" />}
          <Path d={area} fill={`url(#${id})`} />
          <Path d={linha} stroke={cor} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {marcarUltimo && <Circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r={5} fill={cor} stroke={c.card} strokeWidth={2} />}
        </Svg>
      ) : (
        <View style={{ height: altura, justifyContent: 'center' }}>
          <Texto variante="legenda" style={{ textAlign: 'center' }}>
            O gráfico aparece a partir do segundo mês.
          </Texto>
        </View>
      )}
      {rotulos && valores.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          {rotulos.map((r, i) => (
            <Texto key={i} variante="legenda" style={{ fontSize: 11, textTransform: 'capitalize' }}>
              {r}
            </Texto>
          ))}
        </View>
      )}
    </View>
  );
}
