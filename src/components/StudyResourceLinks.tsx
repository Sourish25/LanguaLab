import { useMemo, useState } from 'react';
import {
  getStudyResourcesForSection,
  getStudyResourcesForSkill,
  type ExternalResourceSource,
  type StudySkillKey,
} from '../data/studyExternalResources';
import { playSound } from '../domain/soundFx';

export interface StudyResourceLinksProps {
  skillId: StudySkillKey;
  sectionName?: string | null;
  heading?: string;
  compact?: boolean;
}

export function StudyResourceLinks({
  skillId,
  sectionName,
  heading,
  compact = false,
}: StudyResourceLinksProps) {
  const [sourceFilter, setSourceFilter] = useState<'All' | ExternalResourceSource>('All');

  const allResources = useMemo(
    () =>
      sectionName
        ? getStudyResourcesForSection(skillId, sectionName)
        : getStudyResourcesForSkill(skillId),
    [skillId, sectionName],
  );

  const sources = useMemo(
    () => Array.from(new Set(allResources.map((r) => r.source))),
    [allResources],
  );

  const visibleResources = useMemo(() => {
    if (sourceFilter === 'All') return allResources;
    return allResources.filter((r) => r.source === sourceFilter);
  }, [allResources, sourceFilter]);

  if (allResources.length === 0) return null;

  const title =
    heading ??
    (sectionName ? `${sectionName} Reference Links` : 'Curated Open Practice Links');

  return (
    <section
      className={`panel-card study-resources-card${compact ? ' is-compact' : ''}`}
      aria-label={title}
    >
      <div className="study-resources-head">
        <div>
          <h2 className="study-resources-title">{title}</h2>
          <p className="study-resources-subtitle">
            Original study pointers to official free learning sites. Every link opens in a new tab.
          </p>
        </div>
        <span className="status-tag status-tag-passed">
          {allResources.length} {allResources.length === 1 ? 'Link' : 'Links'}
        </span>
      </div>

      {sources.length > 2 && !compact && (
        <div className="study-resources-filters" role="group" aria-label="Filter reference links by source">
          <button
            type="button"
            className={`study-source-chip${sourceFilter === 'All' ? ' is-active' : ''}`}
            aria-pressed={sourceFilter === 'All'}
            onClick={() => {
              playSound('click');
              setSourceFilter('All');
            }}
          >
            All Sources
          </button>
          {sources.map((src) => {
            const active = sourceFilter === src;
            return (
              <button
                key={src}
                type="button"
                className={`study-source-chip${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => {
                  playSound('click');
                  setSourceFilter(src);
                }}
              >
                {src}
              </button>
            );
          })}
        </div>
      )}

      <ul className="study-resources-list">
        {visibleResources.map((item) => (
          <li key={item.id} className="study-resource-row">
            <div className="study-resource-copy">
              <div className="study-resource-meta">
                <span className="study-resource-source">{item.source}</span>
                <span className="study-resource-tag">{item.focusTag}</span>
                <span className="study-resource-tier">{item.tierHint}</span>
              </div>
              <strong className="study-resource-name">{item.title}</strong>
              <p className="study-resource-note">{item.note}</p>
            </div>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm study-resource-link"
              aria-label={`Open ${item.title} on ${item.source} in a new tab`}
            >
              <span>Open</span>
              <span aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
