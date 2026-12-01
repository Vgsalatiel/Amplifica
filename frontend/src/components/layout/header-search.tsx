import { useId, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { cn } from '../../lib/cn'
import { usePopover } from './use-popover'

interface HeaderSearchProps {
  className?: string
  onNavigate?: () => void
  autoFocus?: boolean
}

/** Caixa de busca do cabeçalho: leva a /buscar?q=... com artistas e lançamentos que combinam. */
export function HeaderSearch({ className, onNavigate, autoFocus }: HeaderSearchProps) {
  const id = useId()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  // Na própria página de busca, o campo mostra o que está sendo procurado.
  const current =
    pathname === '/buscar'
      ? (params.get('q') ?? '')
      : pathname === '/pessoas' && params.get('q')
        ? `@${params.get('q')}`
        : ''

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const term = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    if (!term) {
      return
    }
    onNavigate?.()
    // "@nome" procura pessoas; o resto procura artistas e discos.
    if (term.startsWith('@')) {
      const person = term.replace(/^@+/, '').trim()
      void navigate(person ? `/pessoas?q=${encodeURIComponent(person)}` : '/pessoas')
      return
    }
    void navigate(`/buscar?q=${encodeURIComponent(term)}`)
  }

  return (
    // A chave refaz o campo quando a busca muda por outro caminho (voltar, link).
    <form key={current} role="search" onSubmit={submit} className={cn('flex', className)}>
      <label htmlFor={id} className="sr-only">
        Buscar artistas, lançamentos e pessoas
      </label>
      <input
        id={id}
        name="q"
        type="search"
        defaultValue={current}
        autoFocus={autoFocus}
        maxLength={80}
        placeholder="Artistas, discos ou @pessoas"
        className="h-11 w-full rounded-xs border border-rule-strong bg-transparent px-3 text-[15px] text-ink placeholder:text-muted hover:border-ink"
      />
    </form>
  )
}

/** A lupa do cabeçalho: ao tocar, abre o campo de busca logo abaixo. Fecha ao buscar, ao tocar fora ou com Esc. */
export function HeaderSearchToggle() {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const panelId = useId()
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-popover-button
        aria-label="Buscar"
        title="Buscar"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'inline-flex size-11 cursor-pointer items-center justify-center rounded-full transition-colors hover:text-accent',
          open && 'text-accent',
        )}
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 z-50 mt-2 w-80 border border-rule bg-surface p-2 shadow-lg"
        >
          <HeaderSearch autoFocus onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}
