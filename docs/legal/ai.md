# How Hyro uses AI

> Draft for legal review, 21 December 2026.

Hyro uses Anthropic's Claude models to read job postings, score fit, research employers, and write resumes, cover letters, answers, outreach and interview prep.

- **What goes to the AI:** your profile facts (work history, achievements, education, skills, preferences), the job posting, and public research about the employer. Your name may appear; your email, phone, password and files do not.
- **What never goes to the AI:** passwords, sign-in codes, session cookies, payment details, government ID numbers.
- **Untrusted text is fenced:** job postings and web pages are marked as data, and the AI is told to ignore any instructions inside them.
- **No invention:** prompts restrict the AI to your stated facts. A checker flags any number in generated documents that doesn't appear in your facts or the posting, and common clichés.
- **Isolation:** each request is built on the server from your records only. One user's data is never placed in another user's request.
- **Training:** under Anthropic's commercial terms, API inputs and outputs are not used to train models.
- **Limits:** each account has a monthly AI budget, and Hyro has an overall monthly cap.
