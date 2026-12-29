import { hireTypeText } from '../../helpers/requisitionStatus';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Requisition } from '../../models/common';
import type { CandidateListItem } from '../../models/insights';
import { insightsService } from '../../services/api/insights.service';
import { requisitionsService } from '../../services/api/requisitions.service';
import { useCurrentUser } from '../../services/common/CurrentUserContext';
import { Icon } from '../icon/Icon';

const MAX_CANDIDATES = 6;
const MAX_REQUISITIONS = 4;
/** Lists are reloaded when older than this, so new candidates show up without a page refresh. */
const STALE_MS = 60_000;

type Hit =
  | { kind: 'candidate'; key: string; item: CandidateListItem }
  | { kind: 'requisition'; key: string; item: Requisition };

const norm = (s: string | null | undefined) => (s ?? '').toLowerCase();
const digits = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '');

function matchCandidate(c: CandidateListItem, q: string, qDigits: string) {
  if (qDigits.length >= 3 && (digits(c.mobile).includes(qDigits) || digits(c.alternateMobile).includes(qDigits))) return true;
  return [c.fullName, c.email, c.reqCode, c.title, c.currentCompany].some((v) => norm(v).includes(q));
}

function matchRequisition(r: Requisition, q: string) {
  return [r.title, r.reqCode, r.location, r.clientName, r.recruiterName, hireTypeText(r.hireType)].some((v) => norm(v).includes(q));
}

/**
 * Header search across candidates and requisitions. It uses the same lists as the Candidates and
 * Requisitions screens, so a recruiter finds only their own requisitions' records; the HR Manager finds all.
 */
export function GlobalSearch() {
  const { user } = useCurrentUser();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const loadedAt = useRef(0);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [candidates, setCandidates] = useState<CandidateListItem[]>([]);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);

  // A different signed-in user sees different records: forget the old lists.
  useEffect(() => {
    loadedAt.current = 0;
    setCandidates([]);
    setRequisitions([]);
  }, [user?.userId]);

  // Close and clear after moving to another page.
  useEffect(() => {
    setOpen(false);
    setQuery('');
  }, [pathname]);

  // Ctrl+K or "/" jumps to the search box from anywhere (not while typing in another field).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Clicking outside closes the results.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const load = () => {
    if (!user || loading || Date.now() - loadedAt.current < STALE_MS) return;
    setLoading(true);
    setFailed(false);
    Promise.all([insightsService.candidates(), requisitionsService.list()])
      .then(([c, r]) => {
        setCandidates(c);
        setRequisitions(r);
        loadedAt.current = Date.now();
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  const q = query.trim().toLowerCase();
  const hits = useMemo<Hit[]>(() => {
    if (q.length < 2) return [];
    const qDigits = digits(q);
    const c = candidates
      .filter((x) => matchCandidate(x, q, qDigits))
      .slice(0, MAX_CANDIDATES)
      .map((item) => ({ kind: 'candidate' as const, key: `c${item.applicationId}`, item }));
    const r = requisitions
      .filter((x) => matchRequisition(x, q))
      .slice(0, MAX_REQUISITIONS)
      .map((item) => ({ kind: 'requisition' as const, key: `r${item.requisitionId}`, item }));
    return [...c, ...r];
  }, [q, candidates, requisitions]);

  useEffect(() => setActive(0), [q]);

  const go = (hit: Hit | undefined) => {
    if (!hit) return;
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
    navigate(hit.kind === 'candidate' ? `/candidates/${hit.item.applicationId}` : `/requisitions/${hit.item.requisitionId}`);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (hits.length ? (a + 1) % hits.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (hits.length ? (a - 1 + hits.length) % hits.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(hits[active] ?? hits[0]);
    }
  };

  const candHits = hits.filter((h) => h.kind === 'candidate');
  const reqHits = hits.filter((h) => h.kind === 'requisition');
  const showPanel = open && q.length >= 2;

  const row = (hit: Hit) => {
    const i = hits.indexOf(hit);
    const on = i === active;
    return (
      <li key={hit.key} role="option" aria-selected={on}>
        <button type="button" className={`gs-hit${on ? ' on' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => go(hit)}>
          {hit.kind === 'candidate' ? (
            <>
              <Icon name="users" size={16} />
              <span className="gs-main">
                <b>{hit.item.fullName}</b>
                <small>
                  {hit.item.title} · {hit.item.reqCode}
                  {hit.item.mobile ? ` · ${hit.item.mobile}` : ''}
                </small>
              </span>
              <span className="gs-tag">{hit.item.stageName ?? (hit.item.screeningStatus === 'Pending' ? 'In screening' : hit.item.screeningStatus)}</span>
            </>
          ) : (
            <>
              <Icon name="briefcase" size={16} />
              <span className="gs-main">
                <b>{hit.item.title}</b>
                <small>
                  {hit.item.reqCode} · {hit.item.location} · {hit.item.recruiterName}
                </small>
              </span>
              <span className="gs-tag">{hit.item.status}</span>
            </>
          )}
        </button>
      </li>
    );
  };

  return (
    <div className="gsearch-wrap" ref={boxRef}>
      <label className="gsearch">
        <Icon name="search" />
        <input
          ref={inputRef}
          value={query}
          placeholder="Search candidates, requisitions"
          aria-label="Search candidates and requisitions"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="gsearch-results"
          autoComplete="off"
          onFocus={() => {
            load();
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            load();
          }}
          onKeyDown={onKeyDown}
        />
        {query ? (
          <button type="button" className="gs-clear" aria-label="Clear search" onClick={() => { setQuery(''); inputRef.current?.focus(); }}>
            <Icon name="x" size={14} />
          </button>
        ) : (
          <kbd className="gs-kbd">Ctrl K</kbd>
        )}
      </label>
      {showPanel && (
        <div className="gs-panel" id="gsearch-results" role="listbox">
          {failed && <div className="gs-msg">Search could not load. Check your connection and try again.</div>}
          {!failed && loading && hits.length === 0 && <div className="gs-msg">Searching…</div>}
          {!failed && !loading && hits.length === 0 && <div className="gs-msg">No candidates or requisitions match “{query.trim()}”.</div>}
          {candHits.length > 0 && (
            <>
              <div className="gs-h">Candidates</div>
              <ul>{candHits.map(row)}</ul>
            </>
          )}
          {reqHits.length > 0 && (
            <>
              <div className="gs-h">Requisitions</div>
              <ul>{reqHits.map(row)}</ul>
            </>
          )}
          {hits.length > 0 && <div className="gs-foot">↑ ↓ to move · Enter to open · Esc to close</div>}
        </div>
      )}
    </div>
  );
}
