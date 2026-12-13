export const PROMPT_LIBRARY = [
  {
    id: 'code-review',
    category: 'Coding',
    title: 'Senior Code Review',
    prompt:
      'Review the following code for bugs, security risks, edge cases, and performance improvements. Provide concrete refactored examples:\n\n',
  },
  {
    id: 'system-design',
    category: 'Architecture',
    title: 'System Architecture Breakdown',
    prompt:
      'Design a scalable production architecture for the following system, including database schema, API endpoints, caching, and failure handling:\n\n',
  },
  {
    id: 'email-exec',
    category: 'Writing',
    title: 'Executive Status Update Email',
    prompt:
      'Draft a concise, professional status update email summarizing progress, blockers, and next steps based on these notes:\n\n',
  },
  {
    id: 'study-plan',
    category: 'Learning',
    title: 'Structured Study Plan',
    prompt:
      'Create a 2-week step-by-step learning plan with daily milestones, hands-on exercises, and key concepts for:\n\n',
  },
  {
    id: 'interview-mock',
    category: 'Career',
    title: 'Technical Interview Prep',
    prompt:
      'Give me 5 realistic technical interview questions with ideal answers and follow-up probes for the role of:\n\n',
  },
  {
    id: 'sql-query',
    category: 'Coding',
    title: 'SQL Query Builder & Optimizer',
    prompt:
      'Write an optimized SQL query and explain the indexing strategy for the following requirement:\n\n',
  },
];

export const EMPTY_STATE_SUGGESTIONS = [
  {
    title: 'Debug or optimize code',
    description: 'Analyze errors, trace bugs, or improve time complexity.',
    prompt: 'Explain how to prevent race conditions and memory leaks in React useEffect hooks with clean examples.',
  },
  {
    title: 'Draft a professional email',
    description: 'Write clear, persuasive messages tailored to your audience.',
    prompt: 'Draft a concise project kickoff email to stakeholders outlining goals, timeline, and responsibilities.',
  },
  {
    title: 'Compare architectures',
    description: 'Evaluate trade-offs across databases, APIs, and frameworks.',
    prompt: 'Compare Server-Sent Events (SSE) vs WebSockets for streaming AI chatbot responses.',
  },
  {
    title: 'Research with live web search',
    description: 'Enable Web Search mode for cited, up-to-date answers.',
    prompt: 'Summarize recent best practices for securing Node.js and Express REST APIs in production.',
  },
];
