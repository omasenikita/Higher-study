import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FolderPlus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { EDUCATIONAL_CATEGORIES } from '../data/catalog';
import {
  deleteCategoryRecord,
  saveCategoryRecord,
  slugifyCategoryId,
} from '../lib/dataService';
import type { EducationalCategory } from '../types/domain';

interface CategoriesViewProps {
  categories: EducationalCategory[];
  onCategoriesChange: (next: EducationalCategory[]) => void;
}

const DEFAULT_ID_SET = new Set(EDUCATIONAL_CATEGORIES.map((c) => c.id));

function parseCommaList(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

export function CategoriesView({ categories, onCategoriesChange }: CategoriesViewProps) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newShortLabel, setNewShortLabel] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCoursesRaw, setNewCoursesRaw] = useState('');
  const [newExamsRaw, setNewExamsRaw] = useState('');

  const [courseDrafts, setCourseDrafts] = useState<Record<string, string>>({});
  const [examDrafts, setExamDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const clearFeedback = () => {
    setError(null);
    setSuccess(null);
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const label = newLabel.trim();
    const shortLabel = (newShortLabel.trim() || label).slice(0, 40);
    const courses = parseCommaList(newCoursesRaw);
    const sampleExams = parseCommaList(newExamsRaw);

    if (label.length < 2) {
      setError('Category name must be at least 2 characters.');
      return;
    }
    if (courses.length === 0) {
      setError('Please enter at least one course (separate multiple courses with commas).');
      return;
    }

    const id = slugifyCategoryId(label);
    if (categories.some((c) => c.id === id)) {
      setError(`A category named "${label}" already exists. You can add courses to it below.`);
      return;
    }

    setBusyId('create');
    try {
      const saved = await saveCategoryRecord(
        {
          id,
          label,
          shortLabel,
          description: newDescription.trim() || `Admission counselling for ${label} programs.`,
          courses,
          sampleExams,
        },
        false
      );
      onCategoriesChange([...categories, saved]);
      setNewLabel('');
      setNewShortLabel('');
      setNewDescription('');
      setNewCoursesRaw('');
      setNewExamsRaw('');
      setShowCreateForm(false);
      setSuccess(`Added new category "${saved.label}" with ${saved.courses.length} course(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save new category.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddCourse = async (cat: EducationalCategory, e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const raw = (courseDrafts[cat.id] || '').trim();
    if (!raw) return;

    const additions = parseCommaList(raw);
    const nextCourses = Array.from(new Set([...cat.courses, ...additions])).slice(0, 80);
    if (nextCourses.length === cat.courses.length) {
      setError('That course already exists in this category.');
      return;
    }

    setBusyId(cat.id);
    try {
      const saved = await saveCategoryRecord(
        { ...cat, courses: nextCourses },
        DEFAULT_ID_SET.has(cat.id)
      );
      onCategoriesChange(categories.map((c) => (c.id === cat.id ? saved : c)));
      setCourseDrafts((prev) => ({ ...prev, [cat.id]: '' }));
      setSuccess(`Updated courses in "${cat.label}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add course.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveCourse = async (cat: EducationalCategory, courseToRemove: string) => {
    clearFeedback();
    if (cat.courses.length <= 1) {
      setError('Each category must have at least one course.');
      return;
    }
    const nextCourses = cat.courses.filter((c) => c !== courseToRemove);
    setBusyId(cat.id);
    try {
      const saved = await saveCategoryRecord(
        { ...cat, courses: nextCourses },
        DEFAULT_ID_SET.has(cat.id)
      );
      onCategoriesChange(categories.map((c) => (c.id === cat.id ? saved : c)));
      setSuccess(`Removed "${courseToRemove}" from "${cat.label}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove course.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddExam = async (cat: EducationalCategory, e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const raw = (examDrafts[cat.id] || '').trim();
    if (!raw) return;

    const additions = parseCommaList(raw);
    const nextExams = Array.from(new Set([...cat.sampleExams, ...additions])).slice(0, 30);
    if (nextExams.length === cat.sampleExams.length) {
      setError('That exam is already listed for this category.');
      return;
    }

    setBusyId(cat.id);
    try {
      const saved = await saveCategoryRecord(
        { ...cat, sampleExams: nextExams },
        DEFAULT_ID_SET.has(cat.id)
      );
      onCategoriesChange(categories.map((c) => (c.id === cat.id ? saved : c)));
      setExamDrafts((prev) => ({ ...prev, [cat.id]: '' }));
      setSuccess(`Updated entrance exams for "${cat.label}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add entrance exam.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveExam = async (cat: EducationalCategory, examToRemove: string) => {
    clearFeedback();
    const nextExams = cat.sampleExams.filter((ex) => ex !== examToRemove);
    setBusyId(cat.id);
    try {
      const saved = await saveCategoryRecord(
        { ...cat, sampleExams: nextExams },
        DEFAULT_ID_SET.has(cat.id)
      );
      onCategoriesChange(categories.map((c) => (c.id === cat.id ? saved : c)));
      setSuccess(`Removed "${examToRemove}" from "${cat.label}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove entrance exam.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOrReset = async (cat: EducationalCategory) => {
    clearFeedback();
    const isDefault = DEFAULT_ID_SET.has(cat.id);
    setBusyId(cat.id);
    try {
      await deleteCategoryRecord(cat.id);
      if (isDefault) {
        const baseline = EDUCATIONAL_CATEGORIES.find((d) => d.id === cat.id);
        if (baseline) {
          onCategoriesChange(categories.map((c) => (c.id === cat.id ? baseline : c)));
          setSuccess(`Reset "${baseline.label}" back to its default courses.`);
        }
      } else {
        onCategoriesChange(categories.filter((c) => c.id !== cat.id));
        setSuccess(`Deleted custom category "${cat.label}".`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update category.');
    } finally {
      setBusyId(null);
    }
  };

  const totalCourses = categories.reduce((sum, c) => sum + c.courses.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Categories &amp; Courses
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage educational categories, courses, and entrance exams available in AI voice calls
            with Priyanka Shahane.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            clearFeedback();
            setShowCreateForm((v) => !v);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderPlus className="w-4 h-4" aria-hidden="true" />
          <span>{showCreateForm ? 'Close Form' : 'Add Education Category'}</span>
        </button>
      </div>

      {/* Summary Strip */}
      <section className="bg-surface border border-line rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line">
        <div className="p-5">
          <p className="text-xs text-ink-muted">Total Categories</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-ink">
            {categories.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-ink-muted">Total Courses Listed</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-ink">
            {totalCourses}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-ink-muted">Custom Categories</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-hs-primary">
            {categories.filter((c) => !DEFAULT_ID_SET.has(c.id)).length}
          </p>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs leading-relaxed"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs leading-relaxed">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      {/* New Category Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateCategory}
          className="bg-surface border border-hs-tint-border rounded-xl p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Create New Education Category</h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              aria-label="Close new category form"
              className="p-1 text-ink-muted hover:text-ink rounded cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cat-label" className="block text-xs font-semibold text-ink mb-1">
                Category Name *
              </label>
              <input
                id="cat-label"
                type="text"
                required
                maxLength={80}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="e.g. Study Abroad & Global Degrees"
                className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cat-short" className="block text-xs font-semibold text-ink mb-1">
                Short Label (for charts)
              </label>
              <input
                id="cat-short"
                type="text"
                maxLength={40}
                value={newShortLabel}
                onChange={(e) => setNewShortLabel(e.target.value)}
                placeholder="e.g. Study Abroad"
                className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cat-desc" className="block text-xs font-semibold text-ink mb-1">
              Description
            </label>
            <input
              id="cat-desc"
              type="text"
              maxLength={240}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Brief overview of courses and admission topics in this category"
              className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cat-courses" className="block text-xs font-semibold text-ink mb-1">
                Courses * <span className="font-normal text-ink-muted">(comma separated)</span>
              </label>
              <input
                id="cat-courses"
                type="text"
                required
                value={newCoursesRaw}
                onChange={(e) => setNewCoursesRaw(e.target.value)}
                placeholder="e.g. MS in CS, MBA Abroad, MBBS Abroad"
                className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cat-exams" className="block text-xs font-semibold text-ink mb-1">
                Sample Entrance Exams{' '}
                <span className="font-normal text-ink-muted">(optional, comma separated)</span>
              </label>
              <input
                id="cat-exams"
                type="text"
                value={newExamsRaw}
                onChange={(e) => setNewExamsRaw(e.target.value)}
                placeholder="e.g. IELTS, TOEFL, GRE, GMAT"
                className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 text-xs font-semibold text-ink-muted bg-surface-muted hover:bg-line rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="px-5 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busyId === 'create' ? 'Saving...' : 'Save Category'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Categories Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {categories.map((cat) => {
          const isDefault = DEFAULT_ID_SET.has(cat.id);
          const isBusy = busyId === cat.id;

          return (
            <section
              key={cat.id}
              className="bg-surface border border-line rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <BookOpen className="w-4 h-4 text-hs-primary shrink-0" aria-hidden="true" />
                      <h3 className="text-base font-semibold text-ink truncate">{cat.label}</h3>
                      {!isDefault && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-hs-tint text-hs-primary border border-hs-tint-border">
                          Custom
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ink-muted leading-relaxed">{cat.description}</p>
                  </div>

                  {isDefault ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteOrReset(cat)}
                      title="Reset to default courses"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-ink-muted hover:text-ink border border-line rounded-lg shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteOrReset(cat)}
                      title="Delete custom category"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2] border border-[#FECACA] rounded-lg shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {/* Courses List */}
                <div>
                  <p className="text-[11px] font-semibold text-ink-muted uppercase tracking-wide mb-2">
                    Courses ({cat.courses.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {cat.courses.map((course) => (
                      <span
                        key={course}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md bg-surface-muted border border-line text-ink"
                      >
                        <span>{course}</span>
                        {cat.courses.length > 1 && (
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Remove ${course}`}
                            onClick={() => void handleRemoveCourse(cat, course)}
                            className="text-ink-muted hover:text-[#B91C1C] cursor-pointer disabled:opacity-40"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Add Course Inline Form */}
                <form
                  onSubmit={(e) => void handleAddCourse(cat, e)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={courseDrafts[cat.id] || ''}
                    onChange={(e) =>
                      setCourseDrafts((prev) => ({ ...prev, [cat.id]: e.target.value }))
                    }
                    placeholder="Add course(s), e.g. AI & Robotics, M.Tech"
                    className="flex-1 min-w-0 rounded-lg border border-line bg-surface-muted px-3 py-1.5 text-xs text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isBusy || !(courseDrafts[cat.id] || '').trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </form>

                {/* Entrance Exams */}
                <div className="pt-2 border-t border-line space-y-2">
                  <p className="text-[11px] font-semibold text-ink-muted uppercase tracking-wide">
                    Sample Exams ({cat.sampleExams.length})
                  </p>
                  {cat.sampleExams.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {cat.sampleExams.map((exam) => (
                        <span
                          key={exam}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded bg-hs-tint text-hs-primary border border-hs-tint-border"
                        >
                          <span>{exam}</span>
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Remove exam ${exam}`}
                            onClick={() => void handleRemoveExam(cat, exam)}
                            className="hover:text-[#991B1B] cursor-pointer disabled:opacity-40"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <form
                    onSubmit={(e) => void handleAddExam(cat, e)}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={examDrafts[cat.id] || ''}
                      onChange={(e) =>
                        setExamDrafts((prev) => ({ ...prev, [cat.id]: e.target.value }))
                      }
                      placeholder="Add exam(s), e.g. GATE, IELTS"
                      className="flex-1 min-w-0 rounded-lg border border-line bg-surface-muted px-3 py-1.5 text-xs text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isBusy || !(examDrafts[cat.id] || '').trim()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-ink bg-surface-muted hover:bg-line border border-line rounded-lg shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Exam</span>
                    </button>
                  </form>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
