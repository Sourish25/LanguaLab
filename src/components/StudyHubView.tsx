import { useMemo, useState } from 'react';
import { LIFE_SKILL_SECTIONS } from '../data/lifeSkills';
import { getSkillSections } from '../domain/skillSections';
import { playSound } from '../domain/soundFx';
import type { AllSkill } from '../types/domain';
import { GrammarStudyGuideView } from './GrammarStudyGuideView';
import { ArrowLeftIcon, LifeSkillsIcon, SkillIcon, StudyIcon } from './Icons';

type StudySkillId = AllSkill | 'life-skills';

interface StudySkillMeta {
  id: StudySkillId;
  label: string;
  tagline: string;
  sections: readonly string[];
}

export interface StudyHubViewProps {
  searchQuery?: string;
  onBackToHome: () => void;
}

export function StudyHubView({ searchQuery = '', onBackToHome }: StudyHubViewProps) {
  const [selectedSkillId, setSelectedSkillId] = useState<StudySkillId | null>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);

  const skills: StudySkillMeta[] = useMemo(
    () => [
      {
        id: 'grammar',
        label: 'Grammar',
        tagline: 'Sentence rules, tense precision, and syntax guides.',
        sections: getSkillSections('grammar'),
      },
      {
        id: 'vocabulary',
        label: 'Vocabulary',
        tagline: 'Word roots, synonyms, antonyms, and technical lexis.',
        sections: getSkillSections('vocabulary'),
      },
      {
        id: 'listening',
        label: 'Listening',
        tagline: 'Echo dictation tracks, connected-speech Ear Notes, and YouTube guides.',
        sections: [
          'Short Stories',
          'Conversations',
          'News & Global Briefs',
          'Academic & IELTS',
          'Sounds & Minimal Pairs',
          'Audio-Video Lessons',
        ],
      },
      {
        id: 'reading',
        label: 'Reading',
        tagline: 'Passage analysis, case studies, essays, and news reading.',
        sections: getSkillSections('reading'),
      },
      {
        id: 'writing',
        label: 'Writing',
        tagline: 'Structure, tone, and formats for academic and formal writing.',
        sections: getSkillSections('writing'),
      },
      {
        id: 'speaking',
        label: 'Speaking',
        tagline: 'Pronunciation, fluency, dialogues, debates, and group discussions.',
        sections: getSkillSections('speaking'),
      },
      {
        id: 'life-skills',
        label: 'Life Skills',
        tagline: 'Frameworks for problem solving, decisions, leadership, and empathy.',
        sections: LIFE_SKILL_SECTIONS.map((s) => s.label),
      },
    ],
    [],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleSkills = useMemo(() => {
    if (!normalizedQuery) return skills;
    return skills.filter((sk) => {
      const hay = `${sk.label} ${sk.tagline} ${sk.sections.join(' ')}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [skills, normalizedQuery]);

  const activeSkill = selectedSkillId
    ? skills.find((s) => s.id === selectedSkillId) ?? null
    : null;

  const renderIcon = (id: StudySkillId) =>
    id === 'life-skills' ? <LifeSkillsIcon size={18} /> : <SkillIcon skill={id} size={18} />;

  if (activeSkill?.id === 'grammar') {
    return (
      <GrammarStudyGuideView
        selectedSection={selectedSection}
        onSelectSection={(sec) => setSelectedSection(sec)}
        onBackToAllSkills={() => {
          setSelectedSection(null);
          setSelectedSkillId(null);
        }}
        onBackToHome={onBackToHome}
      />
    );
  }

  if (activeSkill && selectedSection) {
    return (
      <div className="stack-lg">
        <div className="page-header-row">
          <div className="page-title-block">
            <div className="skill-title-row">
              <div className="skill-icon-box">{renderIcon(activeSkill.id)}</div>
              <h1>{selectedSection}</h1>
            </div>
            <p className="page-subtitle">
              {activeSkill.label} · Theory &amp; Study Material
            </p>
          </div>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setSelectedSection(null);
              }}
            >
              <ArrowLeftIcon size={16} />
              <span>Back to {activeSkill.label} Sections</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setSelectedSection(null);
                setSelectedSkillId(null);
              }}
            >
              All 7 Skills
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onBackToHome();
              }}
            >
              Back to Skill Lab
            </button>
          </div>
        </div>

        <section className="panel-card stack-md" aria-label={`${selectedSection} study material`}>
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{selectedSection} Resources</h2>
            <span className="status-tag status-tag-neutral">Coming Soon</span>
          </div>
          <div className="empty-state-box" style={{ padding: '40px 24px', textAlign: 'center' }}>
            <div className="skill-icon-box" style={{ margin: '0 auto 12px' }}>
              <StudyIcon size={20} />
            </div>
            <h3 style={{ margin: '0 0 6px' }}>Coming Soon</h3>
            <p className="muted-copy" style={{ maxWidth: '520px', margin: '0 auto' }}>
              Study notes, theory guides, examples, and curated reference material for {selectedSection} will be added here soon.
            </p>
          </div>
        </section>
      </div>
    );
  }

  if (activeSkill) {
    return (
      <div className="stack-lg">
        <div className="page-header-row">
          <div className="page-title-block">
            <div className="skill-title-row">
              <div className="skill-icon-box">{renderIcon(activeSkill.id)}</div>
              <h1>{activeSkill.label} Study Resources</h1>
            </div>
            <p className="page-subtitle">{activeSkill.tagline}</p>
          </div>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setSelectedSection(null);
                setSelectedSkillId(null);
              }}
            >
              <ArrowLeftIcon size={16} />
              <span>All 7 Skills</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onBackToHome();
              }}
            >
              Back to Skill Lab
            </button>
          </div>
        </div>

        <section className="panel-card stack-md" aria-label={`${activeSkill.label} theory and resources`}>
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Theory &amp; Topic Guides</h2>
            <span className="status-tag status-tag-neutral">Resources Coming Soon</span>
          </div>
          <p className="muted-copy" style={{ fontSize: '0.9rem', margin: 0 }}>
            Open any section below to view its resource area. Study material will be uploaded here soon.
          </p>

          <div className="skills-grid">
            {activeSkill.sections.map((sectionName) => (
              <article key={sectionName} className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <StudyIcon size={16} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.02rem', margin: 0 }}>{sectionName}</h3>
                      <span className="skill-format-tag">Theory &amp; Notes</span>
                    </div>
                  </div>
                  <span className="status-tag status-tag-neutral">Coming Soon</span>
                </div>
                <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                  Theory and practice references for {sectionName} will be uploaded here.
                </p>
                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('click');
                      setSelectedSection(sectionName);
                    }}
                  >
                    Open {sectionName}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="skill-title-row">
            <div className="skill-icon-box">
              <StudyIcon size={18} />
            </div>
            <h1>Study Library</h1>
          </div>
          <p className="page-subtitle">
            Browse all 7 skills for theory, notes, and reference resources (content will be added soon).
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            playSound('click');
            onBackToHome();
          }}
        >
          <ArrowLeftIcon size={16} />
          <span>Back to Skill Lab</span>
        </button>
      </div>

      <section className="panel-card stack-md" aria-labelledby="study-skills-heading">
        <div className="section-header-row" style={{ marginBottom: '4px' }}>
          <div>
            <h2 id="study-skills-heading">All 7 Skills</h2>
            <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
              Select any skill below to view its upcoming theory and resource sections.
            </p>
          </div>
          <span className="meta-label">
            {visibleSkills.length} {visibleSkills.length === 1 ? 'Skill' : 'Skills'}
          </span>
        </div>

        {visibleSkills.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Skills Match Search</h3>
            <p className="muted-copy">Clear your search filter to view all 7 skills.</p>
          </div>
        ) : (
          <div className="skills-grid">
            {visibleSkills.map((sk) => (
              <article key={sk.id} className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">{renderIcon(sk.id)}</div>
                    <div>
                      <h3 style={{ fontSize: '1.06rem', margin: 0 }}>{sk.label}</h3>
                      <span className="skill-format-tag">
                        {sk.sections.length} Sections
                      </span>
                    </div>
                  </div>
                  <span
                    className={`status-tag ${sk.id === 'grammar' ? 'status-tag-passed' : 'status-tag-neutral'}`}
                  >
                    {sk.id === 'grammar' ? '6 Guides Ready' : 'Coming Soon'}
                  </span>
                </div>

                <p className="muted-copy" style={{ fontSize: '0.85rem', margin: 0, lineHeight: 1.5 }}>
                  {sk.tagline}
                </p>

                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('click');
                      setSelectedSection(null);
                      setSelectedSkillId(sk.id);
                    }}
                  >
                    Open {sk.label} Resources
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
