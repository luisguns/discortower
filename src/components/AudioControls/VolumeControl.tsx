import { Icon } from '../ui/Icon'
import { MAX_PARTICIPANT_VOLUME } from '../../storage/preferences'

// Half of the track covers 0–100%, where people actually adjust; the other half
// is the amplification up to the maximum.
const toPosition = (volume: number) =>
  volume <= 1 ? volume * 50 : 50 + ((volume - 1) / (MAX_PARTICIPANT_VOLUME - 1)) * 50
const toVolume = (position: number) =>
  position <= 50 ? position / 50 : 1 + ((position - 50) / 50) * (MAX_PARTICIPANT_VOLUME - 1)

interface VolumeControlProps {
  label: string
  value: number
  disabled?: boolean
  muted?: boolean
  onMuteToggle?: () => void
  onChange: (value: number) => void
}

export const VolumeControl = ({
  label,
  value,
  disabled,
  muted = false,
  onMuteToggle,
  onChange,
}: VolumeControlProps) => {
  const percentage = Math.round(value * 100)
  const position = Math.round(toPosition(value))

  return (
    <div className={`volume-control ${muted ? 'volume-control--muted' : ''}`}>
      {onMuteToggle ? (
        <button
          aria-label={muted ? `${label}: reativar áudio` : `${label}: silenciar`}
          className="volume-control__mute"
          disabled={disabled}
          onClick={onMuteToggle}
          title={muted ? 'Reativar áudio' : 'Silenciar apenas para mim'}
          type="button"
        >
          <Icon name={muted ? 'volumeOff' : 'audio'} />
        </button>
      ) : (
        <Icon name={muted ? 'volumeOff' : 'audio'} />
      )}
      <input
        aria-label={label}
        aria-valuetext={`${percentage}%`}
        disabled={disabled}
        max="100"
        min="0"
        onChange={(event) => onChange(toVolume(Number(event.target.value)))}
        onDoubleClick={() => onChange(1)}
        style={{ '--volume': `${position}%` } as React.CSSProperties}
        title="Clique duas vezes para voltar a 100%"
        type="range"
        value={position}
      />
      <span>{muted ? 'Mudo' : `${percentage}%`}</span>
    </div>
  )
}
