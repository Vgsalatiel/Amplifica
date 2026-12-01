import { useId, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Button } from '../../../components/ui/button'
import { DeleteButton } from '../../../components/ui/delete-button'
import { cn } from '../../../lib/cn'
import { ApiError } from '../../../lib/http'
import { useSession } from '../../auth/hooks/use-session'
import { Avatar } from '../../social/components/person'
import { timeAgo } from '../../social/lib/time-ago'
import {
  useAddComment,
  useComments,
  useDeleteComment,
  useReviewEngagement,
  useToggleLike,
} from '../hooks/use-engagement'

const COMMENT_LIMIT = 500
const action =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3 text-[15px] font-semibold transition-colors hover:text-accent'

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.600-7 10-7 10Z" />
    </svg>
  )
}

function Bubble() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4 3.500V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
    </svg>
  )
}

/**
 * Curtir e comentar uma avaliação. Visitantes veem os números, e os botões levam a entrar. `ready` deixa a
 * lista de fora buscar todos os números de uma vez antes de o cartão pedir os seus.
 */
export function ReviewEngagement({ reviewId, ready = true }: { reviewId: string; ready?: boolean }) {
  const session = useSession()
  const { pathname } = useLocation()
  const signedIn = session.status === 'authenticated'
  const numbers = useReviewEngagement(reviewId, ready)
  const toggle = useToggleLike(reviewId)
  const [open, setOpen] = useState(false)
  const panelId = useId()

  if (!numbers.data) {
    return null
  }
  const { likes, comments, liked } = numbers.data
  const likeLabel = `${likes} ${likes === 1 ? 'curtida' : 'curtidas'}`
  const commentLabel = `${comments} ${comments === 1 ? 'comentário' : 'comentários'}`

  return (
    <div className="mt-3">
      <div className="-ml-3 flex flex-wrap items-center gap-1">
        {signedIn ? (
          <button
            type="button"
            aria-pressed={liked}
            aria-label={liked ? `Descurtir, ${likeLabel}` : `Curtir, ${likeLabel}`}
            disabled={toggle.isPending}
            onClick={() => toggle.mutate(!liked)}
            className={cn(action, liked && 'text-accent')}
          >
            <Heart filled={liked} />
            {likes}
          </button>
        ) : (
          <Link
            to="/entrar"
            state={{ from: pathname }}
            aria-label={`${likeLabel}. Entre para curtir`}
            className={action}
          >
            <Heart filled={false} />
            {likes}
          </Link>
        )}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${open ? 'Fechar' : 'Abrir'} comentários, ${commentLabel}`}
          onClick={() => setOpen((value) => !value)}
          className={cn(action, open && 'text-accent')}
        >
          <Bubble />
          {comments}
        </button>
      </div>
      {toggle.isError && (
        <p role="alert" className="text-sm text-danger">
          Não foi possível curtir. Tente de novo.
        </p>
      )}
      {open && (
        <div id={panelId}>
          <Comments reviewId={reviewId} signedIn={signedIn} />
        </div>
      )}
    </div>
  )
}

function Comments({ reviewId, signedIn }: { reviewId: string; signedIn: boolean }) {
  const { pathname } = useLocation()
  const list = useComments(reviewId, true)
  const add = useAddComment(reviewId)
  const remove = useDeleteComment(reviewId)
  const [text, setText] = useState('')
  const fieldId = useId()

  function submit(event: FormEvent) {
    event.preventDefault()
    const body = text.trim()
    if (body) {
      add.mutate(body, { onSuccess: () => setText('') })
    }
  }

  return (
    <div className="mt-2 max-w-2xl border-l-2 border-rule pl-4">
      {list.isPending ? (
        <p className="text-muted">Carregando comentários…</p>
      ) : list.isError ? (
        <p role="alert" className="text-danger">
          Não foi possível carregar os comentários.
        </p>
      ) : list.data.length === 0 ? (
        <p className="text-muted">Ninguém comentou ainda.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {list.data.map((comment) => (
            <li key={comment.id} className="flex gap-3">
              <Avatar name={comment.author.displayName} avatar={comment.author.avatar} className="size-8" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">
                  <Link to={`/u/${comment.author.username}`} className="font-bold text-ink hover:text-accent">
                    {comment.author.displayName}
                  </Link>{' '}
                  <time dateTime={comment.at}>{timeAgo(comment.at)}</time>
                </p>
                <p className="whitespace-pre-line break-words">{comment.body}</p>
                {comment.canDelete && (
                  <DeleteButton
                    subject={`o comentário de ${comment.author.displayName}`}
                    pending={remove.isPending}
                    onConfirm={() => remove.mutate(comment.id)}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {signedIn ? (
        <form onSubmit={submit} className="mt-4 flex flex-col items-start gap-3">
          <label htmlFor={fieldId} className="sr-only">
            Escreva um comentário
          </label>
          <textarea
            id={fieldId}
            value={text}
            maxLength={COMMENT_LIMIT}
            rows={2}
            placeholder="Escreva um comentário"
            onChange={(event) => setText(event.target.value)}
            className="w-full rounded-xs border border-rule-strong bg-transparent px-3 py-2 text-ink placeholder:text-muted hover:border-ink"
          />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" disabled={add.isPending || text.trim() === ''}>
              {add.isPending ? 'Enviando…' : 'Comentar'}
            </Button>
            <span className="text-sm text-muted">
              {text.length} de {COMMENT_LIMIT}
            </span>
          </div>
          {add.isError && (
            <p role="alert" className="text-danger">
              {add.error instanceof ApiError ? add.error.message : 'Não foi possível comentar. Tente de novo.'}
            </p>
          )}
        </form>
      ) : (
        <p className="mt-4 text-muted">
          <Link
            to="/entrar"
            state={{ from: pathname }}
            className="font-semibold text-ink underline underline-offset-4 hover:text-accent"
          >
            Entre
          </Link>{' '}
          para comentar.
        </p>
      )}
    </div>
  )
}
