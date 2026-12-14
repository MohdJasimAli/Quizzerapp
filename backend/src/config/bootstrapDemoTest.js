const User = require('../models/User');
const Test = require('../models/Test');
const Question = require('../models/Question');

const LEGACY_DEMO_TITLE = 'KAIROS DEMO TEST — Full System Verification (Unlimited Attempts)';
const DEMO_TEST_TITLE = 'The Quizzer Demo Test — Full System Verification (Unlimited Attempts)';

/**
 * Ensures an unlimited-attempt (N attempts) Mixed Demo Test exists for testing
 * MCQs, Coding execution, Camera & Retina/Head tracking, Fullscreen enforcement,
 * and Instant Scorecard evaluation — both locally and on Render.
 */
const bootstrapDemoTest = async () => {
  try {
    const creator =
      (await User.findOne({ role: 'admin' })) ||
      (await User.findOne({ role: 'teacher' }));

    if (!creator) {
      return;
    }

    const now = new Date();
    const fiveYearsAhead = new Date(now.getTime() + 5 * 365 * 24 * 60 * 60 * 1000);

    const existing = await Test.findOne({ title: { $in: [DEMO_TEST_TITLE, LEGACY_DEMO_TITLE] } });
    if (existing) {
      // Rename legacy title, keep window active and unlimited attempts intact
      if (
        existing.title !== DEMO_TEST_TITLE ||
        new Date(existing.endTime) < new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) ||
        existing.maxAttempts < 999999
      ) {
        existing.title = DEMO_TEST_TITLE;
        existing.endTime = fiveYearsAhead;
        existing.maxAttempts = 999999;
        existing.isPublished = true;
        existing.status = 'published';
        await existing.save();
      }
      return existing;
    }

    const demoTest = await Test.create({
      title: DEMO_TEST_TITLE,
      description:
        'Full end-to-end demo assessment with 3 MCQs and 2 Coding challenges. Configured with unlimited (N) attempts so you can test proctoring, eye/head detection, fullscreen rules, code execution, and instant scoring repeatedly.',
      subject: 'General Engineering & Proctoring Demo',
      instructions:
        '1. Camera & Eye/Head Proctoring: Keep your face visible and look toward the screen. Looking away triggers 2 warnings; the 3rd violation ends the test with 0 marks.\n2. Fullscreen & Tab Lock: Exiting fullscreen, switching browser tabs, or losing window focus immediately ends the test with 0 marks.\n3. Unlimited Re-Attempts: You can submit or restart this demo test as many times as needed.\n4. Instant Evaluation: Scores for both MCQs and coding questions are calculated immediately on submission.',
      duration: 20,
      startTime: new Date(now.getTime() - 10 * 60 * 1000),
      endTime: fiveYearsAhead,
      testType: 'mixed',
      status: 'published',
      isPublished: true,
      publishedAt: now,
      createdBy: creator._id,
      assignedTeacher: creator._id,
      maxAttempts: 999999,
      navigationMode: 'free',
      hasNegativeMarking: true,
      negativeMarkValue: 1,
      randomizeQuestions: false,
      randomizeOptions: false,
      releaseResultsMode: 'immediate',
      isResultsReleased: true,
      resultsReleasedAt: now,
      integrityPolicy: {
        warningLimit: 3,
        actionOnLimit: 'auto_submit',
        requireFullscreen: true,
        detectTabSwitch: true,
        requireCamera: true,
        requireRetinaTracking: true,
      },
      targetGroups: ['All Students'],
    });

    const q1 = await Question.create({
      testId: demoTest._id,
      type: 'mcq',
      title: 'Starvation Prevention in Process Scheduling',
      description:
        'Which process scheduling technique dynamically elevates the priority of processes waiting for a long duration in the ready queue to prevent starvation?',
      marks: 5,
      difficulty: 'easy',
      explanation:
        'Aging gradually increases the priority of waiting processes over time, ensuring they eventually execute.',
      order: 1,
      mcqData: {
        negativeMarks: 1,
        options: [
          { id: 'opt1', text: 'Aging Algorithm', isCorrect: true },
          { id: 'opt2', text: 'Shortest Job First (SJF)', isCorrect: false },
          { id: 'opt3', text: 'Round Robin without preemption', isCorrect: false },
          { id: 'opt4', text: 'First-Come First-Served (FCFS)', isCorrect: false },
        ],
      },
    });

    const q2 = await Question.create({
      testId: demoTest._id,
      type: 'mcq',
      title: 'Time Complexity of Balanced BST Search',
      description:
        'What is the worst-case time complexity of searching an element in a balanced Binary Search Tree (such as an AVL or Red-Black Tree) containing N nodes?',
      marks: 5,
      difficulty: 'easy',
      explanation:
        'Balanced BSTs maintain height O(log N), guaranteeing logarithmic worst-case search time.',
      order: 2,
      mcqData: {
        negativeMarks: 1,
        options: [
          { id: 'opt1', text: 'O(N)', isCorrect: false },
          { id: 'opt2', text: 'O(log N)', isCorrect: true },
          { id: 'opt3', text: 'O(1)', isCorrect: false },
          { id: 'opt4', text: 'O(N log N)', isCorrect: false },
        ],
      },
    });

    const q3 = await Question.create({
      testId: demoTest._id,
      type: 'mcq',
      title: 'HTTP Status Code for Unauthenticated Requests',
      description:
        'Which HTTP status code indicates that a request lacks valid authentication credentials for the target resource?',
      marks: 5,
      difficulty: 'medium',
      explanation:
        '401 Unauthorized indicates missing or invalid authentication credentials.',
      order: 3,
      mcqData: {
        negativeMarks: 1,
        options: [
          { id: 'opt1', text: '400 Bad Request', isCorrect: false },
          { id: 'opt2', text: '401 Unauthorized', isCorrect: true },
          { id: 'opt3', text: '404 Not Found', isCorrect: false },
          { id: 'opt4', text: '503 Service Unavailable', isCorrect: false },
        ],
      },
    });

    const q4 = await Question.create({
      testId: demoTest._id,
      type: 'coding',
      title: 'Factorial Calculation',
      description:
        'Write a program that reads an integer N from standard input and prints N! (the factorial of N). Note that 0! = 1.',
      marks: 10,
      difficulty: 'easy',
      order: 4,
      codingData: {
        allowedLanguages: ['python', 'cpp', 'java', 'c'],
        starterCode: {
          python:
            'import sys\n\ndef factorial(n):\n    # Write your solution here\n    pass\n\nif __name__ == "__main__":\n    lines = sys.stdin.read().strip().split()\n    if lines:\n        val = int(lines[0])\n        print(factorial(val))\n',
          cpp:
            '#include <iostream>\nusing namespace std;\n\nlong long factorial(int n) {\n    // Write your solution here\n    return 0;\n}\n\nint main() {\n    int n;\n    if (cin >> n) {\n        cout << factorial(n) << endl;\n    }\n    return 0;\n}\n',
          java:
            'import java.util.Scanner;\n\npublic class Solution {\n    public static long factorial(int n) {\n        // Write your solution here\n        return 0;\n    }\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (sc.hasNextInt()) {\n            System.out.println(factorial(sc.nextInt()));\n        }\n    }\n}\n',
          c:
            '#include <stdio.h>\n\nlong long factorial(int n) {\n    // Write your solution here\n    return 0;\n}\n\nint main() {\n    int n;\n    if (scanf("%d", &n) == 1) {\n        printf("%lld\\n", factorial(n));\n    }\n    return 0;\n}\n',
        },
        sampleTestCases: [
          {
            input: '5',
            expectedOutput: '120',
            explanation: '5! = 5 * 4 * 3 * 2 * 1 = 120',
          },
        ],
        hiddenTestCases: [
          { input: '0', expectedOutput: '1', marksWeight: 1 },
          { input: '7', expectedOutput: '5040', marksWeight: 1 },
        ],
        timeLimit: 2,
        memoryLimit: 256,
      },
    });

    const q5 = await Question.create({
      testId: demoTest._id,
      type: 'coding',
      title: 'Alphanumeric Palindrome Validator',
      description:
        'Write a program that reads a string from standard input and determines whether it is a palindrome. Consider only alphanumeric characters and ignore case.\nPrint `True` if it is a palindrome, otherwise print `False`.',
      marks: 15,
      difficulty: 'medium',
      order: 5,
      codingData: {
        allowedLanguages: ['python', 'cpp', 'java', 'c'],
        starterCode: {
          python:
            'import sys\n\ndef is_palindrome(s):\n    # Write your solution here and return True or False\n    pass\n\nif __name__ == "__main__":\n    raw = sys.stdin.read().strip()\n    print(is_palindrome(raw))\n',
          cpp:
            '#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    string s;\n    getline(cin, s);\n    // Write your solution here and print "True" or "False"\n    return 0;\n}\n',
          java:
            'import java.util.Scanner;\n\npublic class Solution {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String s = sc.hasNextLine() ? sc.nextLine() : "";\n        // Write your solution here and print "True" or "False"\n    }\n}\n',
          c:
            '#include <stdio.h>\n\nint main() {\n    char s[1000];\n    if (!fgets(s, sizeof(s), stdin)) return 0;\n    // Write your solution here and print "True" or "False"\n    return 0;\n}\n',
        },
        sampleTestCases: [
          {
            input: 'racecar',
            expectedOutput: 'True',
            explanation: 'racecar reads the same forwards and backwards',
          },
        ],
        hiddenTestCases: [
          { input: 'A man a plan a canal Panama', expectedOutput: 'True', marksWeight: 1 },
          { input: 'Kairos Club Examination', expectedOutput: 'False', marksWeight: 1 },
        ],
        timeLimit: 2,
        memoryLimit: 256,
      },
    });

    demoTest.questions = [q1._id, q2._id, q3._id, q4._id, q5._id];
    demoTest.questionCount = 5;
    demoTest.totalMarks = 40;
    await demoTest.save();

    console.log(`[Bootstrap] Created unlimited-attempt demo test: ${demoTest.title} (${demoTest._id})`);
    return demoTest;
  } catch (err) {
    console.error('[Bootstrap] Demo test bootstrap error:', err.message);
  }
};

module.exports = bootstrapDemoTest;
