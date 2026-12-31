export interface VstepTemplateItem {
  id: string;
  skill: 'writing-1' | 'writing-2' | 'speaking-1' | 'speaking-2' | 'speaking-3';
  category: string;
  title: string;
  targetBand: string;
  structure: string[];
  skeleton: string;
  powerPhrases: string[];
}

export interface MicroDrillPrompt {
  id: string;
  skill: 'writing-1' | 'writing-2' | 'speaking-2' | 'speaking-3';
  title: string;
  recommendedMinutes: number;
  minWords?: number;
  prepSeconds?: number;
  speakSeconds?: number;
  templateId: string;
  prompt: string;
  mindmap?: {
    center: string;
    nodes: string[];
  };
  suggestedVocab: string[];
}

export interface DictationItem {
  id: string;
  category: string;
  sentence: string;
  missingWord: string;
  hintVi: string;
  source?: string;
}

export const VSTEP_TEMPLATES: VstepTemplateItem[] = [
  {
    id: 'w1-informal',
    skill: 'writing-1',
    category: 'Writing Task 1 — Thư thân mật',
    title: 'Informal Email / Letter (Viết cho bạn bè, người thân)',
    targetBand: 'B1 – B2',
    structure: [
      'Chào hỏi thân mật + hỏi thăm sức khỏe',
      'Nêu lý do viết thư rõ ràng',
      'Trả lời lần lượt 3–4 ý hỏi trong đề (mỗi ý 2–3 câu)',
      'Lời kết thân thiện + mong hồi âm',
    ],
    skeleton: `Dear [Name],

I hope this email finds you well. It has been a while since we last caught up, and I was thrilled to hear about [mention context].

First of all, regarding [Point 1], I would recommend that... [Add 1-2 details].

In addition, about [Point 2], I think it would be a great idea to... [Add reason/example].

Finally, as for [Point 3], please let me know if you need any further help with...

I am really looking forward to hearing from you soon. Take care!

Warm wishes,
[Your Name]`,
    powerPhrases: [
      'It was wonderful to hear from you after such a long time.',
      'I am writing to share some thoughts about...',
      'If I were in your shoes, I would definitely...',
      'Feel free to drop me a line if you need anything else.',
      'Can’t wait to catch up with you soon!',
    ],
  },
  {
    id: 'w1-formal',
    skill: 'writing-1',
    category: 'Writing Task 1 — Thư trang trọng',
    title: 'Formal Email / Letter (Phàn nàn / Xin thông tin / Ứng tuyển)',
    targetBand: 'B2 – C1',
    structure: [
      'Lời chào trang trọng (Dear Sir or Madam / Dear Mr./Ms. ...)',
      'Mục đích viết thư trực tiếp ở câu đầu tiên',
      'Trình bày chi tiết từng vấn đề / yêu cầu mạch lạc',
      'Đề xuất hướng giải quyết + kết thư lịch sự (Yours faithfully / sincerely)',
    ],
    skeleton: `Dear Sir or Madam,

I am writing to inquire about / express my concern regarding [Subject] that occurred on [Date].

Firstly, I would like to point out that [Detail 1]. This situation has caused considerable inconvenience because [Reason].

Furthermore, I would appreciate it if you could clarify [Detail 2] and provide information regarding [Detail 3].

I would be grateful if this matter could be resolved at your earliest convenience. Please do not hesitate to contact me should you require any further details.

I look forward to your prompt response.

Yours faithfully,
[Your Full Name]`,
    powerPhrases: [
      'I am writing with reference to...',
      'I would greatly appreciate it if you could...',
      'To my disappointment, the service fell short of expectations.',
      'I trust that you will give this matter your prompt attention.',
      'Should you need any further clarification, please contact me.',
    ],
  },
  {
    id: 'w2-opinion',
    skill: 'writing-2',
    category: 'Writing Task 2 — Essay',
    title: 'Opinion Essay (Agree or Disagree)',
    targetBand: 'B2 – C1',
    structure: [
      'Mở bài: Paraphrase đề + nêu quan điểm rõ ràng (Totally / Partly agree)',
      'Thân bài 1: Luận điểm chính 1 + Giải thích + Ví dụ thực tế',
      'Thân bài 2: Luận điểm chính 2 + Giải thích + Hệ quả/Ví dụ',
      'Kết bài: Tóm tắt lại 2 luận điểm + khẳng định quan điểm',
    ],
    skeleton: `In recent years, [paraphrase topic] has sparked considerable debate. From my perspective, I strongly agree/disagree with the notion that [thesis statement] for several compelling reasons.

To begin with, the primary reason why I support this view is that [Main Idea 1]. This is mainly because [Explanation]. For instance, [Concrete Example], which clearly demonstrates how [Result].

Furthermore, another significant factor to consider is [Main Idea 2]. Not only does this [Benefit/Impact 1], but it also [Benefit/Impact 2]. Consequently, individuals and society as a whole can reap substantial benefits in the long run.

In conclusion, taking all the aforementioned arguments into account, I firmly believe that [restate opinion]. Therefore, it is advisable that [brief recommendation].`,
    powerPhrases: [
      'It is widely argued that... / There is an ongoing debate regarding...',
      'From my standpoint, I firmly subscribe to the view that...',
      'A compelling argument in favor of this is that...',
      'Not only does it enhance..., but it also fosters...',
      'All things considered, the merits of... far outweigh...',
    ],
  },
  {
    id: 'w2-pros-cons',
    skill: 'writing-2',
    category: 'Writing Task 2 — Essay',
    title: 'Advantages & Disadvantages / Discuss Both Views',
    targetBand: 'B2 – C1',
    structure: [
      'Mở bài: Dẫn dắt xu hướng + nêu mục tiêu bài viết phân tích 2 mặt',
      'Thân bài 1: Mặt tích cực / Quan điểm 1 (2 ý rõ ràng)',
      'Thân bài 2: Mặt hạn chế / Quan điểm 2 (2 ý rõ ràng)',
      'Kết bài: Cân bằng 2 mặt và chốt quan điểm cá nhân',
    ],
    skeleton: `In today’s fast-paced world, [paraphrase topic] has become increasingly prevalent. While this trend brings about numerous undeniable advantages, it also entails several drawbacks that merit careful consideration.

On the one hand, there are several clear benefits associated with [Topic]. Firstly, [Advantage 1 + Explanation]. Moreover, [Advantage 2 + Example]. These positive aspects explain why so many people embrace this development.

On the other hand, the potential disadvantages should not be overlooked. The most noticeable concern is that [Disadvantage 1 + Explanation]. In addition, [Disadvantage 2], which may lead to [Negative consequence] if left unaddressed.

In conclusion, although [Topic] offers remarkable benefits in terms of [summary 1], its adverse effects regarding [summary 2] cannot be ignored. Personally, I believe that the advantages outweigh the disadvantages provided that appropriate measures are taken.`,
    powerPhrases: [
      'This phenomenon presents a double-edged sword.',
      'On the positive side, one cannot deny that...',
      'Conversely, critics point out a number of pressing drawbacks.',
      'A case in point is...',
      'Striking a balance between... and... is therefore essential.',
    ],
  },
  {
    id: 'w2-cause-solution',
    skill: 'writing-2',
    category: 'Writing Task 2 — Essay',
    title: 'Causes / Effects & Solutions Essay',
    targetBand: 'B2 – C1',
    structure: [
      'Mở bài: Nêu thực trạng vấn đề + khẳng định sẽ phân tích nguyên nhân & giải pháp',
      'Thân bài 1: 2 Nguyên nhân gốc rễ (cá nhân + xã hội/chính sách)',
      'Thân bài 2: 2 Giải pháp khả thi tương ứng (chính phủ + người dân)',
      'Kết bài: Tóm gọn nguyên nhân & kêu gọi phối hợp hành động',
    ],
    skeleton: `In contemporary society, [problem] has emerged as one of the most pressing issues worldwide. This essay will examine the underlying causes of this phenomenon before proposing several viable solutions to tackle it.

There are two primary factors contributing to [problem]. The first and foremost cause is [Cause 1], which stems from [Explanation]. Secondly, [Cause 2] also plays a pivotal role, as [Explanation/Example].

To address this issue effectively, concerted efforts from both governments and individuals are required. On a governmental level, authorities should [Solution 1], thereby [Expected result]. On an individual level, citizens ought to [Solution 2] in order to [Expected result].

In conclusion, [problem] is largely driven by [Cause 1 & 2]. However, by implementing strict regulations alongside raising public awareness, this issue can be significantly mitigated.`,
    powerPhrases: [
      'has emerged as an alarming issue that demands urgent attention',
      'One of the root causes of this predicament is...',
      'To tackle / mitigate / alleviate this issue effectively...',
      'Concerted efforts from both authorities and citizens are indispensable.',
      'Raising public awareness plays a pivotal role in...',
    ],
  },
  {
    id: 's2-solution',
    skill: 'speaking-2',
    category: 'Speaking Part 2 — Solution Discussion',
    title: 'Khung chọn 1 trong 3 phương án (Chuẩn ăn điểm B2–C1)',
    targetBand: 'B1 – C1',
    structure: [
      '10s: Nhắc lại tình huống + chốt ngay lựa chọn tốt nhất',
      '50s: Nêu 2 lý do mạnh mẽ + ví dụ cho lựa chọn đã chọn',
      '45s: Giải thích ngắn gọn vì sao KHÔNG chọn phương án 2 & phương án 3',
      '15s: Khẳng định lại lựa chọn tối ưu nhất',
    ],
    skeleton: `If I were in this situation, among the three options—[Option A], [Option B], and [Option C]—I would definitely go for [Chosen Option] as the most suitable choice.

First of all, [Chosen Option] is ideal because [Reason 1 + short example]. On top of that, it is also [Reason 2: cost-effective / practical / enjoyable], which really fits the situation.

As for [Option 2], although it might seem appealing at first, I do not think it is the best idea because [Drawback of Option 2]. Similarly, I would rule out [Option 3] since [Drawback of Option 3].

Therefore, all things considered, [Chosen Option] clearly stands out as the smartest and most practical decision.`,
    powerPhrases: [
      'Among the three options suggested, I strongly believe that ... is the ideal choice.',
      'The first compelling reason is that...',
      'On top of that / What is more...',
      'As for the second option, although it has some merits, ...',
      'I would rule out the last option mainly because...',
      'All in all, ... is definitely the best way to go.',
    ],
  },
  {
    id: 's3-mindmap',
    skill: 'speaking-3',
    category: 'Speaking Part 3 — Topic Development',
    title: 'Khung phát triển Mindmap 3 nhánh + Ý riêng',
    targetBand: 'B2 – C1',
    structure: [
      '15s: Dẫn nhập chủ đề trung tâm (Center Topic)',
      '90s: Lần lượt triển khai 3 nhánh gợi ý (mỗi nhánh 2–3 câu + ví dụ ngắn)',
      '30s: Thêm 1 ý riêng của bản thân (Your own ideas) để ghi điểm C1',
      '15s: Chốt tóm tắt & sẵn sàng trả lời Follow-up questions',
    ],
    skeleton: `Today, I would like to talk about [Center Topic], which has become a very relevant issue in modern life.

First and foremost, one key aspect is [Node 1]. To be more specific, [Explain + 1 quick example].

Moving on to the second point, [Node 2] also plays an important role. For instance, [Explain how it works].

Thirdly, we cannot ignore [Node 3], because [Explain impact].

Besides these three points, from my own perspective, I would like to add one more idea, which is [Your own idea]. This is particularly important because [Brief reason].

To wrap up, [Center Topic] brings significant impacts in terms of [Node 1, 2, 3], and understanding it helps us make better choices.`,
    powerPhrases: [
      'First and foremost, I’d like to highlight...',
      'Moving on to the next point...',
      'Another crucial aspect worth mentioning is...',
      'Beyond the given points, I’d like to add my own idea, which is...',
      'To sum up / All things considered...',
    ],
  },
];

export const VSTEP_MICRO_DRILLS: MicroDrillPrompt[] = [
  {
    id: 'md-w1-1',
    skill: 'writing-1',
    title: 'Email thân mật: Gợi ý địa điểm du lịch cho bạn nước ngoài',
    recommendedMinutes: 10,
    minWords: 120,
    templateId: 'w1-informal',
    prompt:
      'Your English friend, Alex, is planning to visit Vietnam for 5 days next month. Write an email to Alex to:\n- Recommend two must-visit places\n- Suggest local dishes to try\n- Advise on weather and what clothes to pack.\nWrite at least 120 words.',
    suggestedVocab: ['breathtaking', 'cuisine', 'itinerary', 'humid', 'hospitality'],
  },
  {
    id: 'md-w1-2',
    skill: 'writing-1',
    title: 'Email trang trọng: Phàn nàn về khóa học tiếng Anh trực tuyến',
    recommendedMinutes: 10,
    minWords: 120,
    templateId: 'w1-formal',
    prompt:
      'You recently enrolled in an online English course, but you are dissatisfied with the quality of the lessons and technical issues. Write a formal email to the Course Manager to:\n- Explain the problems you encountered\n- State how they affected your exam preparation\n- Request a solution or a partial refund.\nWrite at least 120 words.',
    suggestedVocab: ['dissatisfied', 'disruption', 'compensate', 'promptly', 'inconvenience'],
  },
  {
    id: 'md-w2-1',
    skill: 'writing-2',
    title: 'Essay (Opinion): Học đại học trực tuyến có thay thế lớp học truyền thống?',
    recommendedMinutes: 15,
    minWords: 200,
    templateId: 'w2-opinion',
    prompt:
      'Some people believe that online learning will completely replace traditional classroom education in the near future. To what extent do you agree or disagree? Give reasons and relevant examples from your own knowledge or experience.',
    suggestedVocab: ['flexibility', 'face-to-face interaction', 'self-discipline', 'accessible', 'irreplaceable'],
  },
  {
    id: 'md-w2-2',
    skill: 'writing-2',
    title: 'Essay (Cause & Solution): Ô nhiễm rác thải nhựa ở các đô thị',
    recommendedMinutes: 15,
    minWords: 200,
    templateId: 'w2-cause-solution',
    prompt:
      'Plastic waste has become a serious environmental problem in many major cities. What are the main causes of this issue, and what measures can be taken by governments and individuals to solve it?',
    suggestedVocab: ['single-use plastic', 'eco-friendly', 'legislation', 'mitigate', 'public awareness'],
  },
  {
    id: 'md-s2-1',
    skill: 'speaking-2',
    title: 'Part 2: Chọn quà sinh nhật cho bạn thân thích công nghệ',
    recommendedMinutes: 3,
    prepSeconds: 60,
    speakSeconds: 120,
    templateId: 's2-solution',
    prompt:
      'Situation: Your close friend who loves technology is turning 22 next week. You are considering three gift options: a pair of wireless earbuds, a smartwatch, or a gift voucher for a tech store. Which option do you think is the best choice? Explain why.',
    suggestedVocab: ['practical', 'versatile', 'budget-friendly', 'thoughtful', 'outweigh'],
  },
  {
    id: 'md-s2-2',
    skill: 'speaking-2',
    title: 'Part 2: Cách cải thiện kỹ năng giao tiếp tiếng Anh trong 3 tháng',
    recommendedMinutes: 3,
    prepSeconds: 60,
    speakSeconds: 120,
    templateId: 's2-solution',
    prompt:
      'Situation: You want to improve your English speaking skills within 3 months for an upcoming exam. Three options are suggested: joining an English speaking club, hiring a private online tutor, or practicing daily with AI apps. Which is the best option for you?',
    suggestedVocab: ['personalized feedback', 'fluency', 'confidence', 'cost-effective', 'consistent'],
  },
  {
    id: 'md-s3-1',
    skill: 'speaking-3',
    title: 'Part 3 Mindmap: Lợi ích của việc đọc sách mỗi ngày',
    recommendedMinutes: 4,
    prepSeconds: 60,
    speakSeconds: 180,
    templateId: 's3-mindmap',
    prompt:
      'Topic: Reading books regularly brings numerous benefits to young people.\nFollow-up questions:\n1. Why do many young people prefer watching short videos over reading books?\n2. Should schools require students to read at least one book a month?',
    mindmap: {
      center: 'Benefits of Reading Books',
      nodes: ['Broaden knowledge', 'Reduce stress', 'Improve vocabulary', 'Your own ideas'],
    },
    suggestedVocab: ['broaden horizons', 'unwind', 'concentration', 'lifelong habit', 'digital distraction'],
  },
  {
    id: 'md-s3-2',
    skill: 'speaking-3',
    title: 'Part 3 Mindmap: Tác động của làm việc từ xa (Remote Work)',
    recommendedMinutes: 4,
    prepSeconds: 60,
    speakSeconds: 180,
    templateId: 's3-mindmap',
    prompt:
      'Topic: Working from home has transformed the modern workplace.\nFollow-up questions:\n1. What challenges do employees face when working remotely?\n2. Will hybrid work become the standard in the future?',
    mindmap: {
      center: 'Working from Home',
      nodes: ['Save commuting time', 'Flexible schedule', 'Lower office costs', 'Your own ideas'],
    },
    suggestedVocab: ['work-life balance', 'commute', 'productivity', 'isolation', 'hybrid model'],
  },
];

export const VSTEP_DICTATION_DRILLS: DictationItem[] = [
  {
    id: 'dict-1',
    category: 'VSTEP Part 1 — Thông báo sân bay',
    sentence: 'Passengers on flight VN218 to Da Nang are kindly requested to proceed to gate twelve immediately.',
    missingWord: 'proceed',
    hintVi: 'tiến tới, di chuyển đến (động từ trang trọng)',
  },
  {
    id: 'dict-2',
    category: 'VSTEP Part 1 — Thông báo thư viện',
    sentence: 'Please be reminded that the central library will close thirty minutes earlier today due to system maintenance.',
    missingWord: 'maintenance',
    hintVi: 'bảo trì (danh từ)',
  },
  {
    id: 'dict-3',
    category: 'VSTEP Part 1 — Thông báo học vụ',
    sentence: 'All undergraduate students must submit their final research proposals before five o’clock this Friday.',
    missingWord: 'proposals',
    hintVi: 'đề cương, bản đề xuất (số nhiều)',
  },
  {
    id: 'dict-4',
    category: 'VSTEP Part 1 — Hội thoại công sở',
    sentence: 'We have postponed the quarterly marketing meeting until Tuesday morning because the director is on a business trip.',
    missingWord: 'postponed',
    hintVi: 'trì hoãn (quá khứ phân từ)',
  },
  {
    id: 'dict-5',
    category: 'VSTEP Part 1 — Dự báo thời tiết',
    sentence: 'Heavy rainfall is expected across the northern provinces tonight, so commuters should plan their journeys carefully.',
    missingWord: 'commuters',
    hintVi: 'người đi làm hằng ngày (số nhiều)',
  },
  {
    id: 'dict-6',
    category: 'VSTEP Part 1 — Quảng cáo siêu thị',
    sentence: 'Customers who spend over fifty dollars at our store today will receive a complimentary reusable shopping bag.',
    missingWord: 'complimentary',
    hintVi: 'miễn phí, tặng kèm (tính từ)',
  },
  {
    id: 'dict-7',
    category: 'VSTEP Part 1 — Hội thoại đặt phòng',
    sentence: 'Unfortunately, all standard rooms with a sea view are fully booked for the upcoming holiday weekend.',
    missingWord: 'upcoming',
    hintVi: 'sắp tới (tính từ)',
  },
  {
    id: 'dict-8',
    category: 'VSTEP Part 2 — Bài giảng môi trường',
    sentence: 'Investing in renewable energy sources is widely considered an effective way to reduce carbon emissions.',
    missingWord: 'emissions',
    hintVi: 'khí thải (danh từ số nhiều)',
  },
  {
    id: 'dict-9',
    category: 'VSTEP Part 2 — Bài giảng sức khỏe',
    sentence: 'Maintaining a balanced diet combined with moderate exercise significantly lowers the risk of chronic diseases.',
    missingWord: 'significantly',
    hintVi: 'một cách đáng kể (trạng từ)',
  },
  {
    id: 'dict-10',
    category: 'VSTEP Part 2 — Hội thảo công nghệ',
    sentence: 'Artificial intelligence can automate repetitive tasks, allowing employees to focus on more creative responsibilities.',
    missingWord: 'repetitive',
    hintVi: 'lặp đi lặp lại (tính từ)',
  },
  {
    id: 'dict-11',
    category: 'VSTEP Part 1 — Thông báo tàu hỏa',
    sentence: 'We apologize for the delay caused by technical difficulties and appreciate your patience during this time.',
    missingWord: 'apologize',
    hintVi: 'xin lỗi (động từ)',
  },
  {
    id: 'dict-12',
    category: 'VSTEP Part 2 — Giáo dục đại học',
    sentence: 'Scholarships are awarded annually to applicants who demonstrate outstanding academic achievements and leadership.',
    missingWord: 'demonstrate',
    hintVi: 'thể hiện, chứng minh (động từ)',
  },
];
