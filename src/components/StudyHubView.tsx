import { useMemo, useState } from 'react';
import {
  getLifeSkillSectionsByCategory,
  LIFE_SKILL_CATEGORIES,
  LIFE_SKILL_SECTIONS,
  type LifeSkillCategoryId,
} from '../data/lifeSkills';
import { getSkillSections } from '../domain/skillSections';
import { playSound } from '../domain/soundFx';
import type { AllSkill } from '../types/domain';
import { getStudyResourcesForSection } from '../data/studyExternalResources';
import { GrammarStudyGuideView } from './GrammarStudyGuideView';
import { StudyResourceLinks } from './StudyResourceLinks';
import { WritingStudyGuideView } from './WritingStudyGuideView';
import {
  ArrowLeftIcon,
  LifeSkillCategoryIcon,
  LifeSkillsIcon,
  SkillIcon,
  StudyIcon,
} from './Icons';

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
  const [selectedLifeCategory, setSelectedLifeCategory] = useState<LifeSkillCategoryId | null>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);

  const skills: StudySkillMeta[] = useMemo(
    () => [
      {
        id: 'vocabulary',
        label: 'Vocabulary',
        tagline: 'Word roots, synonyms, antonyms, and technical lexis.',
        sections: getSkillSections('vocabulary'),
      },
      {
        id: 'grammar',
        label: 'Grammar',
        tagline: 'Sentence rules, tense precision, and syntax guides.',
        sections: getSkillSections('grammar'),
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
          'Movies',
          'Audio-Video Lessons',
        ],
      },
      {
        id: 'speaking',
        label: 'Speaking',
        tagline: 'Pronunciation, fluency, dialogues, debates, and group discussions.',
        sections: getSkillSections('speaking'),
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
        tagline: 'Blueprints, annotated models, checklists, and craft handbooks across all 6 formats.',
        sections: getSkillSections('writing'),
      },
      {
        id: 'life-skills',
        label: 'Life Skills',
        tagline: 'Frameworks across Thinking, Feeling, and Collaborating.',
        sections: selectedLifeCategory
          ? getLifeSkillSectionsByCategory(selectedLifeCategory).map((s) => s.label)
          : LIFE_SKILL_SECTIONS.map((s) => s.label),
      },
    ],
    [selectedLifeCategory],
  );

  const englishSkills = useMemo(
    () => skills.filter((sk) => sk.id !== 'life-skills'),
    [skills],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleEnglishSkills = useMemo(() => {
    if (!normalizedQuery) return englishSkills;
    return englishSkills.filter((sk) => {
      const hay = `${sk.label} ${sk.tagline} ${sk.sections.join(' ')}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [englishSkills, normalizedQuery]);

  const visibleLifeCategories = useMemo(() => {
    if (!normalizedQuery) return LIFE_SKILL_CATEGORIES;
    return LIFE_SKILL_CATEGORIES.filter((cat) => {
      const secs = getLifeSkillSectionsByCategory(cat.id)
        .map((s) => `${s.label} ${s.description}`)
        .join(' ');
      return `life skills ${cat.label} ${cat.tagline} ${secs}`.toLowerCase().includes(normalizedQuery);
    });
  }, [normalizedQuery]);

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

  if (activeSkill?.id === 'writing') {
    return (
      <WritingStudyGuideView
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

        <StudyResourceLinks skillId={activeSkill.id} sectionName={selectedSection} />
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
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Section Reference Guides</h2>
            <span className="status-tag status-tag-neutral">Curated Links</span>
          </div>
          <p className="muted-copy" style={{ fontSize: '0.9rem', margin: 0 }}>
            Open any section below for targeted external practice links from official free learning sites.
          </p>

          <div className="skills-grid">
            {activeSkill.sections.map((sectionName) => {
              const sectionCount = getStudyResourcesForSection(activeSkill.id, sectionName).length;
              return (
                <article key={sectionName} className="skill-card">
                  <div className="skill-card-head">
                    <div className="skill-identity">
                      <div className="skill-icon-box">
                        <StudyIcon size={16} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.02rem', margin: 0 }}>{sectionName}</h3>
                        <span className="skill-format-tag">External Pointers</span>
                      </div>
                    </div>
                    <span className="status-tag status-tag-neutral">
                      {sectionCount} {sectionCount === 1 ? 'Link' : 'Links'}
                    </span>
                  </div>
                  <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                    Targeted reference links curated for {sectionName} practice and review.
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
              );
            })}
          </div>
        </section>

        <StudyResourceLinks
          skillId={activeSkill.id}
          heading={`${activeSkill.label} Open Practice Links`}
        />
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
            Browse all 7 skills for theory, notes, and reference guides.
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

      <div className="home-skills-split">
        <section className="panel-card stack-md" aria-labelledby="study-english-heading">
          <div className="section-header-row" style={{ marginBottom: '4px' }}>
            <div>
              <h2 id="study-english-heading">English Communication Skills</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Select any skill below to view theory guides and resource sections.
              </p>
            </div>
            <span className="meta-label">
              {visibleEnglishSkills.length} {visibleEnglishSkills.length === 1 ? 'Skill' : 'Skills'}
            </span>
          </div>

          {visibleEnglishSkills.length === 0 ? (
            <div className="empty-state-box">
              <h3>No English Skills Match Search</h3>
              <p className="muted-copy">Clear your search filter to view all 6 English communication skills.</p>
            </div>
          ) : (
            <div className="skills-grid skills-grid-pairs">
              {visibleEnglishSkills.map((sk) => (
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
                      className={`status-tag ${
                        sk.id === 'grammar' || sk.id === 'writing'
                          ? 'status-tag-passed'
                          : 'status-tag-neutral'
                      }`}
                    >
                      {sk.id === 'grammar'
                        ? '6 Guides Ready'
                        : sk.id === 'writing'
                          ? '6 Craft Guides'
                          : 'Curated Links'}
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
                        setSelectedLifeCategory(null);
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

        <section className="panel-card stack-md" aria-labelledby="study-life-heading">
          <div className="section-header-row" style={{ marginBottom: '4px' }}>
            <div>
              <h2 id="study-life-heading">Life Skills</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Theory and notes across Thinking, Feeling, and Collaborating.
              </p>
            </div>
          </div>

          {visibleLifeCategories.length === 0 ? (
            <div className="empty-state-box">
              <h3>No Life Skills Match Search</h3>
              <p className="muted-copy">Clear your search filter to view Thinking, Feeling, and Collaborating.</p>
            </div>
          ) : (
            <div className="home-life-skills-stack">
              {visibleLifeCategories.map((cat) => {
                const catSections = getLifeSkillSectionsByCategory(cat.id);
                return (
                  <article key={cat.id} className="skill-card">
                    <div className="skill-card-head">
                      <div className="skill-identity">
                        <div className="skill-icon-box">
                          <LifeSkillCategoryIcon category={cat.id} size={18} />
                        </div>
                        <div>
                          <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                            <h3 style={{ fontSize: '1.06rem', margin: 0 }}>{cat.label}</h3>
                            <span className="status-tag status-tag-neutral">
                              {catSections.length} Sections
                            </span>
                          </div>
                          <span className="skill-format-tag">Life Skills Category</span>
                        </div>
                      </div>
                      <span className="status-tag status-tag-neutral">Curated Links</span>
                    </div>

                    <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                      {catSections.map((s) => s.label).join(' · ')}
                    </p>

                    <div style={{ marginTop: 'auto' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          playSound('click');
                          setSelectedSection(null);
                          setSelectedLifeCategory(cat.id);
                          setSelectedSkillId('life-skills');
                        }}
                      >
                        Open {cat.label} Resources
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
