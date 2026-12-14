import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { getTestById, publishTest } from '../services/testService';
import {
  getQuestions,
  addQuestion,
  updateQuestion,
  deleteQuestion,
} from '../services/questionService';
import {
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  FileQuestion,
  Code2,
  Award,
  ArrowLeft,
  Eye,
  Check,
  Save,
  X,
  Sparkles,
  Clock,
  Cpu,
  Terminal,
  Lock,
  RotateCcw,
} from 'lucide-react';

const DEFAULT_STARTER_CODE = {
  python:
    'import sys\n\ndef solution():\n    # Write your solution here\n    pass\n\nif __name__ == "__main__":\n    solution()\n',
  cpp:
    '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your solution here\n    return 0;\n}\n',
  java:
    'import java.util.Scanner;\n\npublic class Solution {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // Write your solution here\n    }\n}\n',
  c:
    '#include <stdio.h>\n\nint main() {\n    // Write your solution here\n    return 0;\n}\n',
};

const LANGUAGE_META = [
  { id: 'python', label: 'Python' },
  { id: 'cpp', label: 'C++' },
  { id: 'java', label: 'Java' },
  { id: 'c', label: 'C' },
];

export const QuestionEditor = () => {
  const { id: testId } = useParams();
  const toast = useToast();
  const navigate = useNavigate();

  const [test, setTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [questionType, setQuestionType] = useState('mcq'); // 'mcq' | 'coding'

  // Form State for Question
  const [qTitle, setQTitle] = useState('');
  const [qDescription, setQDescription] = useState('');
  const [qMarks, setQMarks] = useState(5);
  const [qDifficulty, setQDifficulty] = useState('medium');
  const [qExplanation, setQExplanation] = useState('');

  // MCQ Options State
  const [mcqOptions, setMcqOptions] = useState([
    { id: 'opt_1', text: '', isCorrect: true },
    { id: 'opt_2', text: '', isCorrect: false },
    { id: 'opt_3', text: '', isCorrect: false },
    { id: 'opt_4', text: '', isCorrect: false },
  ]);
  const [mcqNegativeMarks, setMcqNegativeMarks] = useState(1);

  // Coding Specific State
  const [allowedLanguages, setAllowedLanguages] = useState(['python', 'cpp', 'java', 'c']);
  const [activeStarterLang, setActiveStarterLang] = useState('python');
  const [starterCode, setStarterCode] = useState({ ...DEFAULT_STARTER_CODE });
  const [sampleCases, setSampleCases] = useState([
    { input: '', expectedOutput: '', explanation: '' },
  ]);
  const [hiddenCases, setHiddenCases] = useState([
    { input: '', expectedOutput: '', marksWeight: 1 },
  ]);
  const [timeLimit, setTimeLimit] = useState(2);
  const [memoryLimit, setMemoryLimit] = useState(256);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [testRes, qRes] = await Promise.all([
        getTestById(testId),
        getQuestions(testId),
      ]);
      if (testRes.success) setTest(testRes.test);
      if (qRes.success) setQuestions(qRes.questions || []);
    } catch (err) {
      toast.error('Failed to load questions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [testId]);

  const questionCount = questions.length;
  const canPublish = questionCount >= 5 && questionCount <= 20;
  const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 0), 0);

  const resetForm = () => {
    setEditingQuestion(null);
    setQTitle('');
    setQDescription('');
    setQMarks(5);
    setQDifficulty('medium');
    setQExplanation('');
    setMcqOptions([
      { id: 'opt_1', text: '', isCorrect: true },
      { id: 'opt_2', text: '', isCorrect: false },
      { id: 'opt_3', text: '', isCorrect: false },
      { id: 'opt_4', text: '', isCorrect: false },
    ]);
    setMcqNegativeMarks(1);
    setAllowedLanguages(['python', 'cpp', 'java', 'c']);
    setActiveStarterLang('python');
    setStarterCode({ ...DEFAULT_STARTER_CODE });
    setSampleCases([{ input: '', expectedOutput: '', explanation: '' }]);
    setHiddenCases([{ input: '', expectedOutput: '', marksWeight: 1 }]);
    setTimeLimit(2);
    setMemoryLimit(256);
  };

  const handleOpenAdd = (type) => {
    if (questionCount >= 20) {
      toast.error('Maximum limit of 20 questions reached for this test.');
      return;
    }
    resetForm();
    if (type === 'coding') {
      setQMarks(10);
    }
    setQuestionType(type);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (q) => {
    setEditingQuestion(q);
    setQuestionType(q.type);
    setQTitle(q.title || '');
    setQDescription(q.description || '');
    setQMarks(q.marks || 5);
    setQDifficulty(q.difficulty || 'medium');
    setQExplanation(q.explanation || '');

    if (q.type === 'mcq') {
      setMcqOptions(q.mcqData?.options || []);
      setMcqNegativeMarks(q.mcqData?.negativeMarks || 0);
    } else if (q.type === 'coding') {
      const langs = q.codingData?.allowedLanguages?.length
        ? q.codingData.allowedLanguages
        : ['python', 'cpp', 'java', 'c'];
      setAllowedLanguages(langs);
      setActiveStarterLang(langs[0] || 'python');
      setStarterCode({
        python: q.codingData?.starterCode?.python ?? DEFAULT_STARTER_CODE.python,
        cpp: q.codingData?.starterCode?.cpp ?? DEFAULT_STARTER_CODE.cpp,
        java: q.codingData?.starterCode?.java ?? DEFAULT_STARTER_CODE.java,
        c: q.codingData?.starterCode?.c ?? DEFAULT_STARTER_CODE.c,
      });
      setSampleCases(
        q.codingData?.sampleTestCases?.length
          ? q.codingData.sampleTestCases
          : [{ input: '', expectedOutput: '', explanation: '' }]
      );
      setHiddenCases(
        q.codingData?.hiddenTestCases?.length
          ? q.codingData.hiddenTestCases
          : [{ input: '', expectedOutput: '', marksWeight: 1 }]
      );
      setTimeLimit(q.codingData?.timeLimit || 2);
      setMemoryLimit(q.codingData?.memoryLimit || 256);
    }
    setIsModalOpen(true);
  };

  const toggleLanguage = (langId) => {
    if (allowedLanguages.includes(langId)) {
      if (allowedLanguages.length === 1) {
        toast.warning('At least one programming language must be enabled.');
        return;
      }
      const next = allowedLanguages.filter((l) => l !== langId);
      setAllowedLanguages(next);
      if (activeStarterLang === langId) {
        setActiveStarterLang(next[0]);
      }
    } else {
      setAllowedLanguages([...allowedLanguages, langId]);
      setActiveStarterLang(langId);
    }
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();

    if (!qTitle.trim() || !qDescription.trim()) {
      toast.error('Question title and description are required.');
      return;
    }

    if (questionType === 'mcq') {
      if (mcqOptions.some((opt) => !opt.text.trim())) {
        toast.error('All MCQ options must contain text.');
        return;
      }
      if (!mcqOptions.some((opt) => opt.isCorrect)) {
        toast.error('Please select one correct answer option.');
        return;
      }
    } else if (questionType === 'coding') {
      if (allowedLanguages.length === 0) {
        toast.error('Select at least one allowed programming language.');
        return;
      }
      if (sampleCases.length === 0 || sampleCases.some((c) => !c.expectedOutput.trim())) {
        toast.error('Every sample test case must specify an expected output.');
        return;
      }
      if (hiddenCases.some((c) => !c.expectedOutput.trim())) {
        toast.error('Every hidden test case must specify an expected output (or remove empty rows).');
        return;
      }
    }

    const payload = {
      type: questionType,
      title: qTitle.trim(),
      description: qDescription,
      marks: Number(qMarks),
      difficulty: qDifficulty,
      explanation: qExplanation,
      order: editingQuestion ? editingQuestion.order : questionCount + 1,
    };

    if (questionType === 'mcq') {
      payload.mcqData = {
        options: mcqOptions,
        negativeMarks: Number(mcqNegativeMarks),
      };
    } else if (questionType === 'coding') {
      payload.codingData = {
        allowedLanguages,
        starterCode,
        sampleTestCases: sampleCases,
        hiddenTestCases: hiddenCases,
        timeLimit: Number(timeLimit) || 2,
        memoryLimit: Number(memoryLimit) || 256,
      };
    }

    try {
      if (editingQuestion) {
        const res = await updateQuestion(testId, editingQuestion._id, payload);
        if (res.success) {
          toast.success('Question updated successfully.');
        }
      } else {
        const res = await addQuestion(testId, payload);
        if (res.success) {
          toast.success('Question added successfully.');
        }
      }
      setIsModalOpen(false);
      resetForm();
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save question.');
    }
  };

  const handleDelete = async (qId) => {
    if (!window.confirm('Delete this question? Marks will be automatically recalculated.')) return;
    try {
      const res = await deleteQuestion(testId, qId);
      if (res.success) {
        toast.success('Question removed.');
        fetchData();
      }
    } catch (err) {
      toast.error('Failed to delete question.');
    }
  };

  const handlePublishTest = async () => {
    if (!canPublish) {
      toast.error(`Cannot publish: Test must have between 5 and 20 questions (currently ${questionCount}).`);
      return;
    }
    try {
      const res = await publishTest(testId);
      if (res.success) {
        toast.success(res.message);
        fetchData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Publishing failed.');
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center">
        <div className="w-8 h-8 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin mx-auto mb-3"></div>
        <p className="text-sm text-slate-400">Loading question manager...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      {/* Top Breadcrumb & Status */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/teacher/dashboard"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition mb-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <span>{test?.title}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                test?.isPublished
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              }`}
            >
              {test?.isPublished ? 'Published' : 'Draft'}
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Subject: {test?.subject} &bull; Duration: {test?.duration} mins
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Link
            to={`/tests/${testId}/preview`}
            className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition border border-slate-700"
          >
            <Eye className="w-4 h-4" />
            <span>Preview Test</span>
          </Link>

          {!test?.isPublished && (
            <button
              onClick={handlePublishTest}
              disabled={!canPublish}
              className={`py-2 px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                canPublish
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-75'
              }`}
              title={
                canPublish
                  ? 'Publish test for students'
                  : `Need between 5 and 20 questions to publish (currently ${questionCount})`
              }
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Publish Test</span>
            </button>
          )}
        </div>
      </div>

      {/* 5-20 Questions Validation & Auto Calculated Max Marks Banner */}
      <div className="glass-panel p-5 rounded-2xl border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Question Requirement (5 to 20):
            </span>
            <span
              className={`text-sm font-bold font-mono px-2 py-0.5 rounded-lg ${
                canPublish
                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                  : 'bg-amber-950 text-amber-400 border border-amber-500/40'
              }`}
            >
              {questionCount} of 20 Questions
            </span>
          </div>

          <div className="w-full sm:w-64 bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-300 ${
                questionCount < 5 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, (questionCount / 20) * 100)}%` }}
            ></div>
          </div>

          <p className="text-[11px] text-slate-400">
            {questionCount < 5
              ? `Add ${5 - questionCount} more question(s) to meet the minimum publishing requirement.`
              : questionCount > 20
              ? `Remove ${questionCount - 20} question(s) to meet the maximum limit.`
              : 'Validation met! Test can be published.'}
          </p>
        </div>

        {/* Auto Calculated Maximum Marks */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 px-5 text-right w-full sm:w-auto">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
            Total Max Test Score
          </span>
          <p className="text-2xl font-black text-indigo-400 font-mono">
            {totalMarks} <span className="text-xs text-slate-400 font-normal">Marks</span>
          </p>
          <span className="text-[10px] text-slate-500">Sum of individual question marks</span>
        </div>
      </div>

      {/* Add Question Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <FileQuestion className="w-4 h-4 text-indigo-400" />
          <span>Question List ({questionCount})</span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {(test?.testType === 'mixed' || test?.testType === 'mcq') && (
            <button
              onClick={() => handleOpenAdd('mcq')}
              disabled={questionCount >= 20}
              className="py-2 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Add MCQ Question</span>
            </button>
          )}

          {(test?.testType === 'mixed' || test?.testType === 'coding') && (
            <button
              onClick={() => handleOpenAdd('coding')}
              disabled={questionCount >= 20}
              className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-semibold text-xs flex items-center gap-1.5 transition shadow-md shadow-cyan-600/20 disabled:opacity-50"
            >
              <Code2 className="w-4 h-4" />
              <span>Add Coding Problem</span>
            </button>
          )}
        </div>
      </div>

      {/* Question Cards List */}
      {questions.length === 0 ? (
        <div className="py-16 text-center bg-slate-900/30 rounded-3xl border border-slate-800 p-6">
          <FileQuestion className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-white">No questions added yet</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto mb-4">
            Add at least 5 questions using the buttons above to enable publishing.
          </p>
          <div className="flex items-center justify-center gap-2">
            {(test?.testType === 'mixed' || test?.testType === 'mcq') && (
              <button
                onClick={() => handleOpenAdd('mcq')}
                className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                + Add First MCQ
              </button>
            )}
            {(test?.testType === 'mixed' || test?.testType === 'coding') && (
              <button
                onClick={() => handleOpenAdd('coding')}
                className="py-2 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold"
              >
                + Add First Coding Question
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div
              key={q._id}
              className="glass-card rounded-2xl border border-slate-800 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:border-slate-700 transition"
            >
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600/30 text-indigo-300 font-bold text-xs flex items-center justify-center font-mono">
                    {idx + 1}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      q.type === 'coding'
                        ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {q.type}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                    {q.marks} Marks
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize bg-slate-900 text-slate-400">
                    {q.difficulty}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-white">{q.title}</h3>
                <p className="text-xs text-slate-400 mt-1 line-clamp-2">{q.description}</p>

                {q.type === 'mcq' && q.mcqData?.options && (
                  <div className="mt-2.5 text-[11px] text-slate-400 flex items-center gap-3">
                    <span>{q.mcqData.options.length} Options</span>
                    {q.mcqData.negativeMarks > 0 && (
                      <span className="text-rose-400">-{q.mcqData.negativeMarks} Negative Mark</span>
                    )}
                  </div>
                )}

                {q.type === 'coding' && q.codingData && (
                  <div className="mt-2.5 text-[11px] text-slate-400 flex flex-wrap items-center gap-3">
                    <span className="text-cyan-300 font-medium">
                      {q.codingData.sampleTestCases?.length || 0} Sample Cases
                    </span>
                    <span className="text-amber-300 font-medium">
                      {q.codingData.hiddenTestCases?.length || 0} Hidden Cases
                    </span>
                    <span className="text-slate-500">
                      {q.codingData.timeLimit || 2}s / {q.codingData.memoryLimit || 256}MB
                    </span>
                    <div className="flex items-center gap-1">
                      {(q.codingData.allowedLanguages || []).map((lang) => (
                        <span
                          key={lang}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[9px] font-mono uppercase text-slate-300"
                        >
                          {lang}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                <button
                  onClick={() => handleOpenEdit(q)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                  title="Edit Question & Marks"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(q._id)}
                  className="p-2 rounded-xl bg-rose-950/30 hover:bg-rose-950/50 text-rose-400 transition"
                  title="Delete Question"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Question Modal (Add / Edit) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
          <div
            className={`bg-slate-900 border border-slate-800 rounded-3xl w-full my-4 sm:my-6 shadow-2xl relative flex flex-col max-h-[90vh] ${
              questionType === 'coding' ? 'max-w-4xl' : 'max-w-2xl'
            }`}
          >
            {/* Sticky Modal Header */}
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-800 bg-slate-900/95 rounded-t-3xl shrink-0">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                    questionType === 'coding'
                      ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400'
                      : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
                  }`}
                >
                  {questionType === 'coding' ? (
                    <Code2 className="w-5 h-5" />
                  ) : (
                    <FileQuestion className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-white">
                    {editingQuestion
                      ? `Edit ${questionType === 'coding' ? 'Coding Problem' : 'MCQ Question'}`
                      : `Create New ${questionType === 'coding' ? 'Coding Problem' : 'MCQ Question'}`}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {questionType === 'coding'
                      ? 'Define the problem statement, starter boilerplate, languages, execution limits, and grading test cases.'
                      : 'Configure question statement, answer choices, marks, and optional negative marking.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleSaveQuestion} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                {/* Basic Details Card */}
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className={questionType === 'coding' ? 'md:col-span-6' : 'md:col-span-12'}>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Question Title <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={qTitle}
                        onChange={(e) => setQTitle(e.target.value)}
                        placeholder={
                          questionType === 'coding'
                            ? 'e.g. Two Sum / Factorial Calculation'
                            : 'e.g. Binary Search Tree In-order Traversal'
                        }
                        required
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className={questionType === 'coding' ? 'md:col-span-3' : 'md:col-span-6'}>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Marks <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={qMarks}
                        onChange={(e) => setQMarks(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className={questionType === 'coding' ? 'md:col-span-3' : 'md:col-span-6'}>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Difficulty
                      </label>
                      <select
                        value={qDifficulty}
                        onChange={(e) => setQDifficulty(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Problem Statement / Description <span className="text-rose-400">*</span>
                    </label>
                    <textarea
                      value={qDescription}
                      onChange={(e) => setQDescription(e.target.value)}
                      rows={questionType === 'coding' ? 5 : 4}
                      required
                      placeholder={
                        questionType === 'coding'
                          ? 'Describe the problem clearly, input format (stdin), expected output format (stdout), and constraints...'
                          : 'Detailed question text...'
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-3.5 text-xs sm:text-sm text-white leading-relaxed focus:outline-none focus:border-indigo-500"
                    ></textarea>
                  </div>
                </div>

                {/* MCQ Options Field */}
                {questionType === 'mcq' && (
                  <div className="space-y-3 pt-4 border-t border-slate-800">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                        Answer Options (Select the correct choice)
                      </label>
                      {mcqOptions.length < 6 && (
                        <button
                          type="button"
                          onClick={() =>
                            setMcqOptions([
                              ...mcqOptions,
                              { id: `opt_${Date.now()}`, text: '', isCorrect: false },
                            ])
                          }
                          className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold"
                        >
                          + Add Option
                        </button>
                      )}
                    </div>

                    {mcqOptions.map((opt, oIdx) => (
                      <div key={opt.id || oIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="correctOpt"
                          checked={opt.isCorrect}
                          onChange={() => {
                            setMcqOptions(
                              mcqOptions.map((item, idx) => ({
                                ...item,
                                isCorrect: idx === oIdx,
                              }))
                            );
                          }}
                          className="w-4 h-4 text-emerald-500 bg-slate-950 border-slate-700 focus:ring-emerald-500 cursor-pointer"
                          title="Mark as correct answer"
                        />
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) => {
                            const updated = [...mcqOptions];
                            updated[oIdx].text = e.target.value;
                            setMcqOptions(updated);
                          }}
                          placeholder={`Option ${oIdx + 1}`}
                          required
                          className="flex-1 bg-slate-950 border border-slate-700 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-indigo-500"
                        />
                        {mcqOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setMcqOptions(mcqOptions.filter((_, idx) => idx !== oIdx))}
                            className="text-slate-500 hover:text-rose-400 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}

                    <div className="pt-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Negative Penalty (Marks deducted if wrong)
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        value={mcqNegativeMarks}
                        onChange={(e) => setMcqNegativeMarks(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2 px-3.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                )}

                {/* CODING CONFIGURATION SECTIONS */}
                {questionType === 'coding' && (
                  <div className="space-y-6 pt-4 border-t border-slate-800">
                    {/* 1. Allowed Languages & Execution Limits */}
                    <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                            <Terminal className="w-3.5 h-3.5" />
                            <span>Supported Languages & Limits</span>
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Choose which languages students can submit in.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {LANGUAGE_META.map((lang) => {
                            const active = allowedLanguages.includes(lang.id);
                            return (
                              <button
                                key={lang.id}
                                type="button"
                                onClick={() => toggleLanguage(lang.id)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition ${
                                  active
                                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                                    : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
                                }`}
                              >
                                {active && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                                <span>{lang.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                        <div>
                          <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5 mb-1">
                            <Clock className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Time Limit (seconds)</span>
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="15"
                            value={timeLimit}
                            onChange={(e) => setTimeLimit(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5 mb-1">
                            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Memory Limit (MB)</span>
                          </label>
                          <select
                            value={memoryLimit}
                            onChange={(e) => setMemoryLimit(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-cyan-500"
                          >
                            <option value={128}>128 MB</option>
                            <option value={256}>256 MB (Recommended)</option>
                            <option value={512}>512 MB</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* 2. Starter Boilerplate Editor (Per Language Tabs) */}
                    <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                            <Code2 className="w-3.5 h-3.5" />
                            <span>Starter Code Boilerplate</span>
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Provide input/output boilerplate or function stubs only — do not include the solution!
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setStarterCode((prev) => ({
                              ...prev,
                              [activeStarterLang]: DEFAULT_STARTER_CODE[activeStarterLang],
                            }))
                          }
                          className="self-start sm:self-auto px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 flex items-center gap-1 transition"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset Boilerplate</span>
                        </button>
                      </div>

                      {/* Language Tabs */}
                      <div className="flex items-center gap-1.5 border-b border-slate-800 pb-2 overflow-x-auto">
                        {LANGUAGE_META.filter((l) => allowedLanguages.includes(l.id)).map((lang) => (
                          <button
                            key={lang.id}
                            type="button"
                            onClick={() => setActiveStarterLang(lang.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition ${
                              activeStarterLang === lang.id
                                ? 'bg-indigo-600 text-white shadow'
                                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                            }`}
                          >
                            {lang.label}
                          </button>
                        ))}
                      </div>

                      <textarea
                        value={starterCode[activeStarterLang] || ''}
                        onChange={(e) =>
                          setStarterCode((prev) => ({
                            ...prev,
                            [activeStarterLang]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Tab') {
                            e.preventDefault();
                            const el = e.target;
                            const start = el.selectionStart;
                            const end = el.selectionEnd;
                            const val = el.value;
                            const nextVal = val.substring(0, start) + '    ' + val.substring(end);
                            setStarterCode((prev) => ({ ...prev, [activeStarterLang]: nextVal }));
                            setTimeout(() => {
                              el.selectionStart = el.selectionEnd = start + 4;
                            }, 0);
                          }
                        }}
                        rows={7}
                        spellCheck={false}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3.5 text-xs font-mono text-emerald-300 leading-relaxed focus:outline-none focus:border-indigo-500"
                      ></textarea>
                    </div>

                    {/* 3. Sample Test Cases (Visible to Students) */}
                    <div className="p-4 rounded-2xl bg-slate-950/70 border border-emerald-500/20 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5" />
                            <span>Public Sample Test Cases ({sampleCases.length})</span>
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Shown to students and used when they click "Run Sample Tests".
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setSampleCases([
                              ...sampleCases,
                              { input: '', expectedOutput: '', explanation: '' },
                            ])
                          }
                          className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Sample Case</span>
                        </button>
                      </div>

                      <div className="space-y-3">
                        {sampleCases.map((sc, scIdx) => (
                          <div
                            key={scIdx}
                            className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold font-mono text-emerald-400">
                                Sample Case #{scIdx + 1}
                              </span>
                              {sampleCases.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSampleCases(sampleCases.filter((_, idx) => idx !== scIdx))
                                  }
                                  className="text-slate-500 hover:text-rose-400 p-1 rounded transition"
                                  title="Remove sample case"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <span className="text-[10px] text-slate-400 font-mono block mb-1">
                                  Input (stdin):
                                </span>
                                <textarea
                                  value={sc.input}
                                  onChange={(e) => {
                                    const copy = [...sampleCases];
                                    copy[scIdx] = { ...copy[scIdx], input: e.target.value };
                                    setSampleCases(copy);
                                  }}
                                  rows={2}
                                  placeholder="e.g. 5"
                                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                                ></textarea>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-400 font-mono block mb-1">
                                  Expected Output (stdout) <span className="text-rose-400">*</span>
                                </span>
                                <textarea
                                  value={sc.expectedOutput}
                                  onChange={(e) => {
                                    const copy = [...sampleCases];
                                    copy[scIdx] = { ...copy[scIdx], expectedOutput: e.target.value };
                                    setSampleCases(copy);
                                  }}
                                  rows={2}
                                  required
                                  placeholder="e.g. 120"
                                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                                ></textarea>
                              </div>
                            </div>

                            <div>
                              <span className="text-[10px] text-slate-400 font-mono block mb-1">
                                Explanation (optional):
                              </span>
                              <input
                                type="text"
                                value={sc.explanation || ''}
                                onChange={(e) => {
                                  const copy = [...sampleCases];
                                  copy[scIdx] = { ...copy[scIdx], explanation: e.target.value };
                                  setSampleCases(copy);
                                }}
                                placeholder="e.g. 5! = 5 * 4 * 3 * 2 * 1 = 120"
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 4. Hidden Test Cases (Private Server Grading) */}
                    <div className="p-4 rounded-2xl bg-slate-950/70 border border-amber-500/20 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Private Hidden Test Cases ({hiddenCases.length})</span>
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Never exposed to students. Used on submission to award full or partial marks.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setHiddenCases([
                              ...hiddenCases,
                              { input: '', expectedOutput: '', marksWeight: 1 },
                            ])
                          }
                          className="px-3 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-1 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Hidden Case</span>
                        </button>
                      </div>

                      {hiddenCases.length === 0 ? (
                        <p className="text-xs text-slate-500 italic py-2">
                          No hidden test cases configured (grading will only use sample cases).
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {hiddenCases.map((hc, hcIdx) => (
                            <div
                              key={hcIdx}
                              className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold font-mono text-amber-400">
                                  Hidden Case #{hcIdx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHiddenCases(hiddenCases.filter((_, idx) => idx !== hcIdx))
                                  }
                                  className="text-slate-500 hover:text-rose-400 p-1 rounded transition"
                                  title="Remove hidden case"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                <div className="sm:col-span-5">
                                  <span className="text-[10px] text-slate-400 font-mono block mb-1">
                                    Hidden Input:
                                  </span>
                                  <textarea
                                    value={hc.input}
                                    onChange={(e) => {
                                      const copy = [...hiddenCases];
                                      copy[hcIdx] = { ...copy[hcIdx], input: e.target.value };
                                      setHiddenCases(copy);
                                    }}
                                    rows={2}
                                    placeholder="e.g. 0"
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                                  ></textarea>
                                </div>
                                <div className="sm:col-span-5">
                                  <span className="text-[10px] text-slate-400 font-mono block mb-1">
                                    Hidden Expected Output <span className="text-rose-400">*</span>
                                  </span>
                                  <textarea
                                    value={hc.expectedOutput}
                                    onChange={(e) => {
                                      const copy = [...hiddenCases];
                                      copy[hcIdx] = { ...copy[hcIdx], expectedOutput: e.target.value };
                                      setHiddenCases(copy);
                                    }}
                                    rows={2}
                                    required
                                    placeholder="e.g. 1"
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                                  ></textarea>
                                </div>
                                <div className="sm:col-span-2">
                                  <span className="text-[10px] text-slate-400 font-mono block mb-1">
                                    Weight:
                                  </span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={hc.marksWeight ?? 1}
                                    onChange={(e) => {
                                      const copy = [...hiddenCases];
                                      copy[hcIdx] = {
                                        ...copy[hcIdx],
                                        marksWeight: Number(e.target.value) || 1,
                                      };
                                      setHiddenCases(copy);
                                    }}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Optional Teacher Explanation / Feedback (Shown after results released)
                  </label>
                  <textarea
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    rows={2}
                    placeholder="Editorial notes or solution hints shown to students once results are released..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2 px-3.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                  ></textarea>
                </div>
              </div>

              {/* Sticky Modal Footer */}
              <div className="px-6 py-4 flex items-center justify-end gap-3 border-t border-slate-800 bg-slate-900/95 rounded-b-3xl shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="py-2.5 px-4 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/30 flex items-center gap-1.5 transition"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingQuestion ? 'Update Question' : 'Save Question'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
