import { Icon } from '../ui/Icon'

interface CallMiniBarProps {
  title: string
  detail: string
  live: boolean
  micEnabled: boolean
  micDisabled: boolean
  onMicrophoneToggle: () => void
  onReturn: () => void
  onLeave: () => void
}

export const CallMiniBar = ({ title, detail, live, micEnabled, micDisabled, onMicrophoneToggle, onReturn, onLeave }: CallMiniBarProps) => (
  <>
    {live && (
      <button aria-label="Voltar para a call" className="call-mini__open" onClick={onReturn} type="button">
        <span><Icon name="expand" /> Voltar para a call</span>
      </button>
    )}
    <div className="call-mini__bar">
      <button className="call-mini__title" onClick={onReturn} title="Voltar para a call" type="button">
        <strong>{title}</strong>
        <small className={live ? 'is-live' : ''}><i /> {detail}</small>
      </button>
      <button
        aria-label={micEnabled ? 'Desligar microfone' : 'Ligar microfone'}
        className={micEnabled ? '' : 'is-muted'}
        disabled={micDisabled}
        onClick={onMicrophoneToggle}
        title={micEnabled ? 'Desligar microfone' : 'Ligar microfone'}
        type="button"
      >
        <Icon name={micEnabled ? 'mic' : 'micOff'} />
      </button>
      <button aria-label="Sair da call" className="is-danger" onClick={onLeave} title="Sair da call" type="button">
        <Icon name="leave" />
      </button>
    </div>
  </>
)
