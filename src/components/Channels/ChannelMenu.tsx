import { useState, type FormEvent, type ReactNode } from 'react'
import { reportFailure } from '../../services/observability'
import type { ChannelSummary, ContextMenuPoint, FriendProfile, SocialOverview } from '../../types'
import { ActionMenu, ActionMenuItem } from '../ui/ActionMenu'
import { Icon } from '../ui/Icon'
import { ProfileAvatar } from '../ui/ProfileAvatar'
import { StyledProfileName } from '../ui/StyledProfileName'

export type ChannelMenuPage = 'main' | 'invite' | 'call' | 'rename'

export interface ChannelActions {
  createCall: (channelId: string, name: string) => Promise<unknown>
  createInvite: (channelId: string) => Promise<string>
  inviteFriend: (conversationId: string, channelId: string) => Promise<unknown>
  rename: (channelId: string, name: string) => Promise<unknown>
}

const expectedErrors: Record<string, string> = {
  ALREADY_MEMBER: 'Essa pessoa já faz parte do canal.',
  INVITE_PENDING: 'Essa pessoa já tem um convite esperando resposta.',
}

const copyText = async (value: string) => {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const area = document.createElement('textarea')
    area.value = value
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const copied = document.execCommand('copy')
    area.remove()
    if (!copied) throw new Error('CLIPBOARD_UNAVAILABLE')
  }
}

/** Options of a channel, the same in the lobby and during a call. */
export const ChannelMenu = ({
  channel,
  social,
  actions,
  point,
  initialPage = 'main',
  subtitle = 'Opções do canal',
  children,
  footer,
  onArchive,
  onClose,
  onDone,
}: {
  channel: ChannelSummary
  social: SocialOverview
  actions: ChannelActions
  point: ContextMenuPoint
  initialPage?: ChannelMenuPage
  subtitle?: string
  /** Call controls, shown between the invites and the channel management. */
  children?: ReactNode
  footer?: ReactNode
  onArchive?: () => void
  onClose: () => void
  onDone: (message: string) => void
}) => {
  const [page, setPage] = useState<ChannelMenuPage>(initialPage)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const open = (next: ChannelMenuPage) => {
    setPage(next)
    setName('')
    setError('')
  }

  const run = async (key: string, action: () => Promise<unknown>, success: string, failure: string) => {
    if (busy) return
    setBusy(key)
    setError('')
    try {
      await action()
      onClose()
      onDone(success)
    } catch (reason) {
      const code = reason instanceof Error ? reason.message : ''
      if (expectedErrors[code]) {
        setError(expectedErrors[code])
        setBusy('')
        return
      }
      reportFailure(`channels.menu.${key.split(':')[0]}`, reason)
      setError(failure)
      setBusy('')
    }
  }

  const copyInvite = () => run(
    'copy',
    async () => copyText(await actions.createInvite(channel.id)),
    'Link de convite copiado. Vale por 7 dias.',
    'Não foi possível copiar o convite. Tente de novo.',
  )

  const inviteFriend = (friend: FriendProfile) => {
    const conversation = social.conversations.find((item) => item.friend.userId === friend.userId)
    if (!conversation) {
      setError(`Abra uma conversa com ${friend.displayName} antes de convidar.`)
      return
    }
    void run(
      `friend:${friend.userId}`,
      () => actions.inviteFriend(conversation.id, channel.id),
      `Convite enviado para ${friend.displayName}.`,
      `Não foi possível convidar ${friend.displayName} agora.`,
    )
  }

  const submitName = (event: FormEvent) => {
    event.preventDefault()
    const value = name.trim()
    if (!value) return
    if (page === 'call') void run('call', () => actions.createCall(channel.id, value), 'Nova call criada no canal.', 'Não foi possível criar essa call.')
    else void run('rename', () => actions.rename(channel.id, value), 'Canal renomeado.', 'Não foi possível renomear esse canal.')
  }

  const copyItem = channel.canManage && (
    <ActionMenuItem
      detail="Vale por 7 dias, para até 10 pessoas"
      disabled={Boolean(busy)}
      icon="copy"
      label={busy === 'copy' ? 'Criando convite…' : 'Copiar link de convite'}
      onClick={() => void copyInvite()}
    />
  )

  return (
    <ActionMenu
      label={`Opções de ${channel.name}`}
      onClose={onClose}
      point={point}
      subtitle={page === 'invite' ? 'Convidar para o canal' : subtitle}
      title={channel.name}
    >
      {page === 'main' && (
        <>
          <ActionMenuItem icon="userPlus" label="Convidar amigo" onClick={() => open('invite')} />
          {copyItem}
          {children && <hr />}
          {children}
          {channel.canManage && (
            <>
              <hr />
              <ActionMenuItem icon="audio" label="Nova call" onClick={() => open('call')} />
              <ActionMenuItem icon="settings" label="Renomear canal" onClick={() => open('rename')} />
            </>
          )}
          {channel.canManage && onArchive && (
            <>
              <hr />
              <ActionMenuItem danger icon="warning" label="Arquivar canal" onClick={onArchive} />
            </>
          )}
          {footer && <hr />}
          {footer}
        </>
      )}

      {page === 'invite' && (
        <>
          {social.friends.length ? (
            <div className="channel-menu__friends">
              {social.friends.map((friend) => (
                <button
                  className="action-menu__item"
                  disabled={Boolean(busy)}
                  key={friend.userId}
                  onClick={() => inviteFriend(friend)}
                  type="button"
                >
                  <ProfileAvatar avatarDataUrl={friend.avatarDataUrl} className="action-menu__avatar" name={friend.displayName} />
                  <span>
                    <StyledProfileName style={friend.nameStyle}>{friend.displayName}</StyledProfileName>
                    <small>{busy === `friend:${friend.userId}` ? 'Enviando convite…' : friend.online ? 'Online' : `@${friend.username}`}</small>
                  </span>
                  <Icon name="send" />
                </button>
              ))}
            </div>
          ) : (
            <p className="channel-menu__empty">Adicione amigos na tela inicial para convidá-los por aqui.</p>
          )}
          {copyItem && <hr />}
          {copyItem}
        </>
      )}

      {(page === 'call' || page === 'rename') && (
        <form className="channel-menu__form" onSubmit={submitName}>
          <label>
            {page === 'call' ? 'Nome da nova call' : 'Novo nome do canal'}
            <input
              autoFocus
              maxLength={48}
              onChange={(event) => setName(event.target.value)}
              placeholder={page === 'call' ? 'Ex.: Ranked' : channel.name}
              value={name}
            />
          </label>
          <div>
            <button onClick={() => open('main')} type="button">Voltar</button>
            <button disabled={!name.trim() || Boolean(busy)} type="submit">
              {busy ? 'Salvando…' : page === 'call' ? 'Criar call' : 'Salvar'}
            </button>
          </div>
        </form>
      )}

      {page === 'invite' && initialPage === 'main' && (
        <>
          <hr />
          <ActionMenuItem icon="back" label="Voltar" onClick={() => open('main')} />
        </>
      )}
      {error && <p className="channel-menu__error" role="alert">{error}</p>}
    </ActionMenu>
  )
}
