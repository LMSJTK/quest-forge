import { ArrowRightCircle, AlertTriangle } from 'lucide-react';
import type { ProposalCardPayload } from '@shared/types/assistant';

interface Props {
  proposal: ProposalCardPayload;
  onLoadProposal: (proposal: ProposalCardPayload) => void;
}

export function ProposalCard({ proposal, onLoadProposal }: Props) {
  return (
    <div className="proposal-card" data-proposal-kind={proposal.kind}>
      <div className="row-between">
        <strong style={{ fontSize: 12, color: 'var(--gold)' }}>{proposal.title}</strong>
        <span className="badge">{proposal.kind.replace(/_/g, ' ')}</span>
      </div>

      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{proposal.summary}</div>

      {proposal.kind === 'draft_asset_prompt' && (
        <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
          "{proposal.prompt.slice(0, 90)}..."
        </div>
      )}

      {proposal.kind === 'write_npc_dialog' && (
        <>
          <div style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--text-primary)' }}>
            “{proposal.dialogLines[0]}”
          </div>
          {proposal.consistencyWarning && (
            <div className="proposal-warning">
              <AlertTriangle size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {proposal.consistencyWarning}
            </div>
          )}
        </>
      )}

      <button
        type="button"
        id={`btn-load-proposal-${proposal.id}`}
        className="btn btn-sm btn-gold"
        onClick={() => onLoadProposal(proposal)}
      >
        <ArrowRightCircle size={12} /> Load into Editor
      </button>
    </div>
  );
}
