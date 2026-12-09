// Widget da tela inicial do Android: saldo, gastos do mês e um "+" para lançar sem abrir o app inteiro.
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export type DadosWidget = { saldo: string; saiu: string; entrou: string; mes: string; destaque: `#${string}`; oculto: boolean };

export function WidgetSaldo({ d }: { d: DadosWidget }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundGradient: { from: '#16171B', to: '#0B0B0D', orientation: 'TL_BR' }, borderRadius: 24, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <TextWidget text="merreca" style={{ fontSize: 13, color: '#9A9CA3', fontWeight: '700', letterSpacing: 0.06 }} />
        <TextWidget text={d.mes} style={{ fontSize: 12, color: '#6B6D74' }} />
      </FlexWidget>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
          <TextWidget text="Saldo" style={{ fontSize: 12, color: '#9A9CA3' }} />
          <TextWidget text={d.saldo} style={{ fontSize: 26, color: '#FFFFFF', fontWeight: '800' }} maxLines={1} />
        </FlexWidget>
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'merreca://transacao' }}
          accessibilityLabel="Novo lançamento"
          style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: d.destaque, justifyContent: 'center', alignItems: 'center' }}
        >
          <TextWidget text="+" style={{ fontSize: 30, color: '#FFFFFF', fontWeight: '700' }} />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', flexGap: 8 }}>
        <FlexWidget style={{ flex: 1, backgroundColor: 'rgba(34, 181, 133, 0.16)', borderRadius: 12, padding: 8, flexDirection: 'column' }}>
          <TextWidget text="↙ Entrou" style={{ fontSize: 11, color: '#3DDC97' }} />
          <TextWidget text={d.entrou} style={{ fontSize: 14, color: '#FFFFFF', fontWeight: '700' }} maxLines={1} />
        </FlexWidget>
        <FlexWidget style={{ flex: 1, backgroundColor: 'rgba(240, 82, 82, 0.16)', borderRadius: 12, padding: 8, flexDirection: 'column' }}>
          <TextWidget text="↗ Saiu" style={{ fontSize: 11, color: '#FF7A7A' }} />
          <TextWidget text={d.saiu} style={{ fontSize: 14, color: '#FFFFFF', fontWeight: '700' }} maxLines={1} />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
