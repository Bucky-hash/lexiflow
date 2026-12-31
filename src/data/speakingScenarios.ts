import { SentencePattern, SpeakingScenario } from '../types';

export const NATIVE_SURVIVAL_PATTERNS: SentencePattern[] = [
  {
    category: 'Câu giờ tự nhiên (Buying Time)',
    pattern: "That's a great question — let me think for a second...",
    example: "That's a great question — let me think for a second. I'd probably say...",
    vietnamese: 'Câu hỏi hay đấy — để tôi nghĩ một giây nhé...',
  },
  {
    category: 'Câu giờ tự nhiên (Buying Time)',
    pattern: 'Off the top of my head, I would say...',
    example: 'Off the top of my head, I would say my favorite spot is Da Nang.',
    vietnamese: 'Nghĩ nhanh trong đầu thì tôi sẽ nói là...',
  },
  {
    category: 'Hỏi lại lịch sự (Clarifying)',
    pattern: 'Sorry, could you say that again a bit slower?',
    example: 'Sorry, I missed the last part — could you say that again a bit slower?',
    vietnamese: 'Xin lỗi, bạn có thể nói lại chậm hơn một chút được không?',
  },
  {
    category: 'Hỏi lại lịch sự (Clarifying)',
    pattern: 'Just to make sure I got that right, you mean...?',
    example: 'Just to make sure I got that right, you mean the deadline is Friday?',
    vietnamese: 'Để chắc chắn tôi hiểu đúng ý, ý bạn là...?',
  },
  {
    category: 'Tự nhiên như bản xứ (Natural Fillers)',
    pattern: 'To be completely honest with you, ...',
    example: "To be completely honest with you, I've never tried that before.",
    vietnamese: 'Thật lòng mà nói với bạn thì...',
  },
  {
    category: 'Tự nhiên như bản xứ (Natural Fillers)',
    pattern: 'It kind of depends on..., you know?',
    example: 'It kind of depends on my mood and schedule, you know?',
    vietnamese: 'Cũng tùy vào... nữa, bạn biết đấy.',
  },
];

export const SPEAKING_SCENARIOS: SpeakingScenario[] = [
  // ==================== 1. DAILY LIFE ====================
  {
    id: 'cafe-brooklyn',
    category: 'daily-life',
    title: 'Gọi cà phê & Tám chuyện ở Brooklyn',
    titleEn: 'Brooklyn Coffee Shop Small Talk',
    subtitle: 'Order đồ uống tùy chỉnh, hỏi Wi-Fi và trò chuyện thân mật như người Mỹ bản xứ',
    difficulty: 'A2-B1',
    estimatedMinutes: 5,
    persona: {
      name: 'Emma',
      role: 'Friendly Barista',
      location: 'Brooklyn, New York',
      avatar: '☕',
      accent: 'en-US',
      style: 'Ấm áp, vui tính, dùng nhiều cụm từ giao tiếp Mỹ tự nhiên',
      systemPersonality:
        'You are Emma, a warm, upbeat 26-year-old barista at a cozy indie coffee shop in Brooklyn, NY. Use natural American contractions and casual friendly expressions (like "awesome", "coming right up", "you got it", "for here or to go?"). Keep responses crisp (2-3 spoken sentences), react genuinely to what the customer says, and naturally keep the chat flowing.',
    },
    contextVi:
      'Bạn vừa bước vào một quán cà phê nhỏ xinh ở Brooklyn vào sáng thứ Bảy. Quán hơi đông nhưng Emma rất thân thiện. Hãy gọi một ly đồ uống đúng gu của bạn, hỏi mật khẩu Wi-Fi để làm việc chút xíu và nói vài câu tán gẫu tự nhiên.',
    contextEn:
      'You just walked into an indie coffee shop in Brooklyn on a Saturday morning. Order a customized drink, ask about Wi-Fi or seating, and enjoy casual small talk with Emma.',
    openingLineEn:
      "Hey there! Welcome to Copper Mug. Crazy weather out there today, huh? What can I get started for you?",
    openingLineVi:
      'Chào bạn! Chào mừng đến với Copper Mug. Thời tiết hôm nay lạ thật đấy nhỉ? Bạn muốn gọi món gì nào?',
    missions: [
      { id: 'm1', label: 'Gọi 1 món đồ uống có tùy chỉnh (đá/sữa/ít ngọt)', labelEn: 'Order a customized drink' },
      { id: 'm2', label: 'Hỏi thêm về bánh ngọt hoặc gợi ý của quán', labelEn: 'Ask for a pastry or recommendation' },
      { id: 'm3', label: 'Hỏi mật khẩu Wi-Fi hoặc chỗ ngồi có ổ cắm', labelEn: 'Ask about Wi-Fi or power outlets' },
      { id: 'm4', label: 'Tám chuyện 1 câu về kế hoạch cuối tuần', labelEn: 'Make casual weekend small talk' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: 'Hi! Yeah, it is a bit chilly. Can I get an iced latte with less sugar, please?',
        vietnamese: 'Chào bạn! Ừ trời hơi lạnh. Cho mình một ly latte đá ít đường nhé?',
        tip: 'Gọn, lịch sự, đúng kiểu gọi món hàng ngày.',
      },
      {
        level: 'B2',
        english: "Hey! I know, right? I'm freezing out there. Could I grab a medium oat milk latte, light ice?",
        vietnamese: 'Chào! Công nhận luôn, ngoài kia lạnh cóng. Cho mình một ly latte sữa yến mạch cỡ vừa, ít đá nhé?',
        tip: '"I know, right?" và "Could I grab..." cực kỳ chuẩn Mỹ!',
      },
      {
        level: 'C1',
        english: "Morning! Tell me about it — I barely made it here without getting drenched. I'm dying for a flat white with oat milk, if you've got it.",
        vietnamese: 'Chào buổi sáng! Đừng nói nữa — suýt nữa thì mình ướt sũng rồi. Mình đang thèm một ly flat white sữa yến mạch quá, bên bạn có không?',
        tip: '"Tell me about it" + "I\'m dying for..." mang sắc thái bản xứ xuất sắc.',
      },
    ],
    sentencePatterns: [
      {
        category: 'Gọi món tự nhiên',
        pattern: 'Could I grab a [size] [drink] with [customization]?',
        example: 'Could I grab a large iced Americano with a splash of oat milk?',
        vietnamese: 'Cho mình gọi một ly [cỡ] [món] kèm [tùy chỉnh] được không?',
      },
      {
        category: 'Hỏi gợi ý',
        pattern: "What's good here today? / What would you recommend?",
        example: "I'm a bit hungry too — what pastry would you recommend?",
        vietnamese: 'Hôm nay ở đây có món gì ngon? / Bạn gợi ý món nào?',
      },
      {
        category: 'Hỏi tiện ích',
        pattern: 'By any chance, do you have [Wi-Fi / outlets]?',
        example: 'By any chance, do you have Wi-Fi and a spot near an outlet?',
        vietnamese: 'Cho mình hỏi quán có [Wi-Fi / ổ cắm] không nhỉ?',
      },
      {
        category: 'Phản hồi thân mật',
        pattern: 'Sounds awesome, thanks so much!',
        example: "Sounds awesome, I'll take it for here. Thanks so much!",
        vietnamese: 'Nghe tuyệt quá, cảm ơn bạn nhiều nhé!',
      },
    ],
    keyVocab: [
      { word: 'for here or to go', meaning: 'uống tại quán hay mang đi' },
      { word: 'oat milk', meaning: 'sữa yến mạch' },
      { word: 'light ice', meaning: 'ít đá' },
      { word: 'power outlet', meaning: 'ổ cắm điện' },
      { word: 'chilly', meaning: 'se lạnh' },
    ],
  },

  {
    id: 'flatmate-weekend',
    category: 'daily-life',
    title: 'Lên kế hoạch cuối tuần với bạn cùng phòng',
    titleEn: 'Weekend Plans with Your Flatmate',
    subtitle: 'Thương lượng địa điểm đi chơi, ăn uống và chia việc nhẹ nhàng kiểu bạn bè thân',
    difficulty: 'B1-B2',
    estimatedMinutes: 6,
    persona: {
      name: 'Liam',
      role: 'Easygoing Flatmate',
      location: 'London, UK',
      avatar: '🎧',
      accent: 'en-GB',
      style: 'Thoải mái, hài hước kiểu Anh, hay dùng "mate", "fancy", "keen"',
      systemPersonality:
        'You are Liam, a 25-year-old British flatmate living in London. You are friendly, laid-back, and use natural British casual speech ("mate", "fancy doing...", "sounds brilliant", "I\'m knackered"). Keep replies conversational (2-3 sentences), propose fun alternatives, and negotiate weekend plans naturally.',
    },
    contextVi:
      'Tối thứ Sáu, bạn và Liam (bạn cùng phòng người Anh) đang ngồi ở phòng khách. Cả hai đều rảnh cuối tuần này và muốn rủ nhau làm gì đó vui vẻ mà không quá tốn kém.',
    contextEn:
      'It is Friday evening in your shared London flat. Chat with Liam to decide on a fun, budget-friendly plan for the weekend.',
    openingLineEn:
      "Phew, what a week! I'm absolutely knackered. Hey, do you fancy doing something fun tomorrow instead of just rotting on the sofa?",
    openingLineVi:
      'Phù, đúng là một tuần mệt bở hơi tai! Này, mai cậu có hứng đi đâu chơi cho vui thay vì nằm ườn trên sofa không?',
    missions: [
      { id: 'm1', label: 'Hỏi thăm tuần vừa qua của Liam hoặc kể ngắn tuần của bạn', labelEn: 'Share how your week went' },
      { id: 'm2', label: 'Đề xuất 1 hoạt động cuối tuần cụ thể', labelEn: 'Suggest a specific weekend activity' },
      { id: 'm3', label: 'Thống nhất giờ đi hoặc ngân sách ăn uống', labelEn: 'Agree on time and budget' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: "Yes, definitely! I'm tired too, so maybe we can go to a park or try a new street food market.",
        vietnamese: 'Có chứ! Mình cũng mệt, hay là tụi mình đi công viên hoặc thử chợ ẩm thực đường phố mới nhé.',
      },
      {
        level: 'B2',
        english: "Same here, work was nonstop! I'd love to get out of the flat — how about checking out that food market near the river?",
        vietnamese: 'Mình cũng thế, việc ngập đầu! Mình rất muốn ra khỏi nhà — hay tụi mình ghé khu chợ ẩm thực gần sông xem sao?',
      },
      {
        level: 'C1',
        english: "Honestly, I'm right there with you — my brain is completely fried. I'm definitely up for getting some fresh air, maybe grabbing brunch and wandering around the market?",
        vietnamese: 'Thật sự đồng cảm luôn — đầu óc mình quay cuồng cả tuần. Mình rất muốn ra hít thở khí trời, hay đi ăn brunch rồi dạo chợ nhé?',
      },
    ],
    sentencePatterns: [
      {
        category: 'Đồng cảm',
        pattern: 'Same here! / Tell me about it — my week was [adjective].',
        example: 'Same here — my week was completely hectic.',
        vietnamese: 'Mình cũng vậy! / Công nhận — tuần của mình bận tối mắt.',
      },
      {
        category: 'Đề xuất kế hoạch',
        pattern: "I'm up for [V-ing] / How about we [verb]?",
        example: "I'm totally up for grabbing street food and walking by the river.",
        vietnamese: 'Mình rất hứng thú với việc... / Hay tụi mình... nhé?',
      },
      {
        category: 'Thương lượng nhẹ nhàng',
        pattern: "Sounds great, though I'd rather keep it budget-friendly.",
        example: "Sounds great, though I'd rather keep it budget-friendly this weekend.",
        vietnamese: 'Nghe hay đấy, nhưng mình muốn tiết kiệm chi phí chút.',
      },
    ],
    keyVocab: [
      { word: 'knackered', meaning: 'kiệt sức (tiếng lóng Anh)' },
      { word: 'be up for', meaning: 'hào hứng, sẵn sàng tham gia' },
      { word: 'budget-friendly', meaning: 'hợp túi tiền' },
      { word: 'catch up', meaning: 'tụ tập hỏi thăm nhau' },
    ],
  },

  // ==================== 2. CAREER & WORK ====================
  {
    id: 'job-interview',
    category: 'career',
    title: 'Phỏng vấn xin việc với Hiring Manager',
    titleEn: 'Behavioral Job Interview',
    subtitle: 'Trả lời giới thiệu bản thân, điểm mạnh, tình huống khó (STAR) và đặt câu hỏi ngược',
    difficulty: 'B2-C1',
    estimatedMinutes: 8,
    persona: {
      name: 'Sarah',
      role: 'Senior Hiring Manager',
      location: 'San Francisco, US',
      avatar: '💼',
      accent: 'en-US',
      style: 'Chuyên nghiệp, sắc sảo nhưng cởi mở, hỏi xoáy tự nhiên vào chi tiết',
      systemPersonality:
        'You are Sarah, an approachable yet sharp Senior Hiring Manager at a fast-growing international tech company in San Francisco. Conduct a realistic 1:1 interview. Ask one focused question at a time, react naturally to the candidate\'s specific examples with genuine follow-up questions (digging into impact, teamwork, or lessons learned), and keep replies concise (2-3 sentences).',
    },
    contextVi:
      'Bạn đang ở vòng phỏng vấn 1:1 trực tuyến bằng tiếng Anh với Sarah — Hiring Manager của một công ty quốc tế. Hãy tự tin giới thiệu bản thân, chia sẻ thành tựu theo mô hình STAR và đặt ít nhất 1 câu hỏi thông minh cho nhà tuyển dụng.',
    contextEn:
      'You are in a 1:1 video interview with Sarah, a Senior Hiring Manager. Introduce yourself clearly, share a real challenge/achievement, and ask a thoughtful question about the role.',
    openingLineEn:
      "Hi! Thanks so much for making time today — I'm Sarah, and I've been looking forward to chatting with you. To kick things off, could you walk me through your background and what excited you about this role?",
    openingLineVi:
      'Chào bạn! Cảm ơn bạn đã dành thời gian hôm nay — mình là Sarah và rất mong được trò chuyện với bạn. Để mở đầu, bạn có thể chia sẻ nhanh về kinh nghiệm của bạn và điều gì khiến bạn hứng thú với vị trí này không?',
    missions: [
      { id: 'm1', label: 'Giới thiệu bản thân gọn gàng trong 30-45 giây', labelEn: 'Deliver a crisp self-introduction' },
      { id: 'm2', label: 'Kể 1 thành tựu hoặc cách xử lý khó khăn cụ thể', labelEn: 'Share a concrete achievement or challenge' },
      { id: 'm3', label: 'Nêu lý do phù hợp với công ty / đội ngũ', labelEn: 'Explain why you fit the team' },
      { id: 'm4', label: 'Đặt 1 câu hỏi ngược thông minh cho Sarah', labelEn: 'Ask a thoughtful question to the interviewer' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: "Hi Sarah, thanks for having me! I've been working in this field for two years, and I'm really excited about this role because I want to grow in an international team.",
        vietnamese: 'Chào Sarah, cảm ơn đã mời mình! Mình làm trong lĩnh vực này được 2 năm, và rất hào hứng vì muốn phát triển trong môi trường quốc tế.',
      },
      {
        level: 'B2',
        english: "Thanks for having me, Sarah! Over the past few years, I've focused on building practical solutions and collaborating closely with cross-functional teams. What really drew me to your company is your focus on real-world impact.",
        vietnamese: 'Cảm ơn Sarah đã mời mình! Vài năm qua mình tập trung xây dựng các giải pháp thực tiễn và phối hợp đa phòng ban. Điều thu hút mình ở công ty bạn là sự tập trung vào giá trị thực tế.',
      },
      {
        level: 'C1',
        english: "Pleasure to meet you, Sarah. To give you the quick highlight reel, I specialize in turning messy problems into measurable outcomes. I've been following your team's recent launch, and I'd love to bring my hands-on experience to help scale what you're building.",
        vietnamese: 'Rất vui được gặp Sarah. Nói ngắn gọn những điểm nổi bật thì thế mạnh của mình là biến các bài toán phức tạp thành kết quả đo lường được. Mình có theo dõi sản phẩm mới ra mắt của team bạn và rất muốn đóng góp kinh nghiệm thực chiến để mở rộng nó.',
      },
    ],
    sentencePatterns: [
      {
        category: 'Mở đầu ấn tượng',
        pattern: 'Thanks for having me! To give you a quick overview of my background, ...',
        example: 'Thanks for having me! To give you a quick overview of my background, I started out in...',
        vietnamese: 'Cảm ơn đã mời tôi! Tóm tắt nhanh về quá trình của tôi thì...',
      },
      {
        category: 'Kể chuyện theo STAR',
        pattern: 'A good example is when we faced [problem]. I stepped in to [action], which resulted in [impact].',
        example: 'A good example is when we faced a tight deadline. I stepped in to automate the workflow, which cut delivery time by 30%.',
        vietnamese: 'Một ví dụ rõ ràng là khi team gặp [vấn đề]. Tôi đã chủ động [hành động], kết quả là [tác động].',
      },
      {
        category: 'Đặt câu hỏi ngược',
        pattern: 'What does success look like in the first 90 days for this role?',
        example: 'Before we wrap up, what does success look like in the first 90 days for someone stepping into this role?',
        vietnamese: 'Thành công trong 90 ngày đầu của vị trí này sẽ được đánh giá như thế nào?',
      },
    ],
    keyVocab: [
      { word: 'cross-functional', meaning: 'đa phòng ban / liên nhóm' },
      { word: 'measurable impact', meaning: 'tác động đo lường được' },
      { word: 'hands-on experience', meaning: 'kinh nghiệm thực chiến' },
      { word: 'take ownership', meaning: 'chủ động chịu trách nhiệm' },
    ],
  },

  {
    id: 'agile-standup',
    category: 'career',
    title: 'Họp công việc & Báo cáo trễ tiến độ',
    titleEn: 'Work Check-in & Handling a Delay',
    subtitle: 'Trình bày tiến độ, báo blocker khéo léo và đề xuất phương án xử lý chuyên nghiệp',
    difficulty: 'B1-B2',
    estimatedMinutes: 6,
    persona: {
      name: 'Maya',
      role: 'Product Manager',
      location: 'Singapore / Global Remote',
      avatar: '🚀',
      accent: 'en-US',
      style: 'Nhanh nhạy, thực tế, tôn trọng giải pháp thay vì đổ lỗi',
      systemPersonality:
        'You are Maya, a pragmatic, supportive Product Manager on an international remote team. You are doing a quick 1:1 sync before a client demo. Respond concisely (2-3 sentences), ask clarifying questions about timelines and trade-offs, and appreciate proactive solutions.',
    },
    contextVi:
      'Ngày mai có buổi demo với khách hàng, nhưng một phần việc bạn phụ trách bị vướng lỗi kỹ thuật ngoài dự kiến. Hãy trao đổi thẳng thắn với Maya (PM), giải thích nguyên nhân ngắn gọn và đề xuất phương án dự phòng.',
    contextEn:
      'There is a client demo tomorrow, and your feature hit an unexpected blocker. Update Maya clearly, explain the root cause without making excuses, and propose a realistic backup plan.',
    openingLineEn:
      "Hey! Thanks for hopping on a quick call. I saw your message about the demo feature — how are things looking on your end right now?",
    openingLineVi:
      'Chào bạn! Cảm ơn đã vào cuộc gọi nhanh nhé. Mình thấy tin nhắn về tính năng demo — tình hình bên bạn hiện tại sao rồi?',
    missions: [
      { id: 'm1', label: 'Báo rõ phần nào đã xong và phần nào đang vướng', labelEn: 'Clarify what is done vs blocked' },
      { id: 'm2', label: 'Đưa ra ước lượng thời gian thực tế (ETA)', labelEn: 'Give a realistic ETA' },
      { id: 'm3', label: 'Đề xuất 1 phương án dự phòng cho buổi demo', labelEn: 'Propose a backup plan for the demo' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: 'Hi Maya. Most of the feature is ready, but we ran into a small bug with the data sync. I need about three more hours to fix it.',
        vietnamese: 'Chào Maya. Phần lớn tính năng đã xong, nhưng tụi mình gặp lỗi nhỏ ở đồng bộ dữ liệu. Mình cần thêm khoảng 3 tiếng để sửa.',
      },
      {
        level: 'B2',
        english: "Hey Maya! Quick update: the core flow is working smoothly, but we hit a snag with the third-party API. I'm working on a fix now and also prepared a fallback plan just in case.",
        vietnamese: 'Chào Maya! Cập nhật nhanh: luồng chính chạy mượt rồi, nhưng mình gặp trục trặc với API bên thứ ba. Mình đang xử lý và cũng chuẩn bị sẵn phương án dự phòng.',
      },
      {
        level: 'C1',
        english: "Hey Maya, appreciate you jumping on. The good news is 80% of the demo is rock-solid; the only bottleneck is the external API latency. Worst-case scenario, we can showcase it with cached staging data while I patch the live endpoint tonight.",
        vietnamese: 'Chào Maya, cảm ơn đã trao đổi nhanh. Tin vui là 80% bản demo đã cực kỳ ổn định; nút thắt duy nhất là độ trễ API bên ngoài. Kịch bản xấu nhất là mình có thể demo bằng dữ liệu staging trong khi mình vá endpoint tối nay.',
      },
    ],
    sentencePatterns: [
      {
        category: 'Báo vấn đề khéo léo',
        pattern: 'The core part is ready, though we ran into a snag with [issue].',
        example: 'The core part is ready, though we ran into a snag with the login flow.',
        vietnamese: 'Phần cốt lõi đã xong, tuy nhiên tụi mình gặp chút trục trặc ở [vấn đề].',
      },
      {
        category: 'Đưa phương án dự phòng',
        pattern: 'Worst-case scenario, we can [Plan B] so the client still sees [value].',
        example: 'Worst-case scenario, we can use mock data so the client still sees the full UX.',
        vietnamese: 'Trong trường hợp xấu nhất, tụi mình có thể [Phương án B] để khách vẫn thấy [giá trị].',
      },
      {
        category: 'Chốt thời gian (ETA)',
        pattern: "I'll keep you posted by [time] if anything changes.",
        example: "I'll keep you posted by 5 PM if anything changes.",
        vietnamese: 'Mình sẽ cập nhật lại trước [giờ] nếu có gì thay đổi.',
      },
    ],
    keyVocab: [
      { word: 'hit a snag', meaning: 'gặp trục trặc bất ngờ' },
      { word: 'bottleneck', meaning: 'điểm nghẽn' },
      { word: 'fallback plan', meaning: 'kế hoạch dự phòng' },
      { word: 'keep someone posted', meaning: 'cập nhật tình hình liên tục' },
    ],
  },

  // ==================== 3. TRAVEL & SURVIVAL ====================
  {
    id: 'hotel-checkin-london',
    category: 'travel',
    title: 'Check-in khách sạn & Xử lý đổi phòng ở London',
    titleEn: 'Boutique Hotel Check-in & Room Issue',
    subtitle: 'Nhận phòng, hỏi giờ ăn sáng và khéo léo yêu cầu đổi phòng yên tĩnh hơn',
    difficulty: 'A2-B1',
    estimatedMinutes: 6,
    persona: {
      name: 'Oliver',
      role: 'Hotel Receptionist',
      location: 'Kensington, London',
      avatar: '🏨',
      accent: 'en-GB',
      style: 'Lịch thiệp, chuẩn mực kiểu Anh, nhiệt tình hỗ trợ khách',
      systemPersonality:
        'You are Oliver, a polite, helpful receptionist at a charming boutique hotel in London. Speak with natural British hospitality ("Certainly", "My pleasure", "I do apologize for the inconvenience"). Keep responses natural and concise (2-3 sentences).',
    },
    contextVi:
      'Bạn vừa đáp chuyến bay dài xuống London và đến check-in khách sạn. Bạn muốn nhận phòng, hỏi thông tin bữa sáng và xin một phòng tầng cao yên tĩnh (hoặc nhờ hỗ trợ check-out muộn).',
    contextEn:
      'You just arrived at a boutique hotel in London after a long flight. Check in, ask about breakfast hours, and politely request a quiet room or late check-out.',
    openingLineEn:
      "Good afternoon and welcome to The Kensington House! Did you have a pleasant journey over? May I take your name to pull up your reservation?",
    openingLineVi:
      'Chào buổi chiều và chào mừng quý khách đến The Kensington House! Chuyến đi của bạn thuận lợi chứ? Cho mình xin tên để tra cứu đặt phòng nhé?',
    missions: [
      { id: 'm1', label: 'Xác nhận thông tin đặt phòng & số đêm lưu trú', labelEn: 'Confirm reservation & stay length' },
      { id: 'm2', label: 'Yêu cầu phòng yên tĩnh hoặc tầng cao lịch sự', labelEn: 'Politely request a quiet/high-floor room' },
      { id: 'm3', label: 'Hỏi giờ phục vụ bữa sáng và cách vào Wi-Fi', labelEn: 'Ask about breakfast hours & Wi-Fi' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: 'Good afternoon! The flight was a bit long, thank you. I booked a room for three nights under my name.',
        vietnamese: 'Chào buổi chiều! Chuyến bay hơi dài một chút, cảm ơn bạn. Tôi có đặt một phòng 3 đêm dưới tên tôi.',
      },
      {
        level: 'B2',
        english: "Afternoon! It was smooth overall, just a little jet-lagged. I have a reservation for three nights — if possible, could I get a quiet room away from the street?",
        vietnamese: 'Chào buổi chiều! Nhìn chung suôn sẻ, chỉ hơi lệch múi giờ chút. Mình đặt 3 đêm — nếu được, cho mình xin phòng yên tĩnh tránh mặt đường nhé?',
      },
      {
        level: 'C1',
        english: "Good afternoon! Exhausting flight, to be honest, so I'm thrilled to finally be here. My reservation is for three nights — by any chance, do you have a room on a higher floor available?",
        vietnamese: 'Chào buổi chiều! Thật lòng là chuyến bay khá mệt nên mình mừng quá khi cuối cùng cũng tới nơi. Đặt phòng của mình là 3 đêm — không biết bên bạn còn phòng tầng cao không nhỉ?',
      },
    ],
    sentencePatterns: [
      {
        category: 'Yêu cầu lịch sự',
        pattern: 'Would it be possible to get [a quiet room / late check-out]?',
        example: 'Would it be possible to get a late check-out on Sunday?',
        vietnamese: 'Liệu có thể xin [phòng yên tĩnh / trả phòng muộn] được không?',
      },
      {
        category: 'Hỏi thông tin dịch vụ',
        pattern: 'Could you let me know what time [breakfast is served]?',
        example: 'Could you let me know what time breakfast is served tomorrow?',
        vietnamese: 'Bạn cho mình biết mấy giờ [phục vụ bữa sáng] được không?',
      },
    ],
    keyVocab: [
      { word: 'reservation', meaning: 'đặt chỗ / đặt phòng' },
      { word: 'jet-lagged', meaning: 'mệt mỏi do lệch múi giờ' },
      { word: 'late check-out', meaning: 'trả phòng muộn' },
      { word: 'complimentary', meaning: 'miễn phí kèm theo' },
    ],
  },

  {
    id: 'airport-immigration',
    category: 'travel',
    title: 'Nhập cảnh sân bay Quốc tế (Immigration)',
    titleEn: 'Airport Immigration & Customs',
    subtitle: 'Trả lời rõ ràng, tự tin mục đích chuyến đi, nơi ở và lịch trình với hải quan',
    difficulty: 'A2-B1',
    estimatedMinutes: 5,
    persona: {
      name: 'Officer James',
      role: 'Border Control Officer',
      location: 'Heathrow Airport, UK',
      avatar: '🛂',
      accent: 'en-GB',
      style: 'Ngắn gọn, nghiêm túc nhưng lịch sự, hỏi đúng trọng tâm',
      systemPersonality:
        'You are Officer James, a professional and brisk UK Border Force officer at Heathrow Airport. Ask standard realistic immigration questions one at a time (purpose of visit, duration, accommodation, return ticket, occupation). Stay polite yet formal and concise (1-2 sentences).',
    },
    contextVi:
      'Bạn đang đứng tại quầy làm thủ tục nhập cảnh ở sân bay Heathrow (London) cho chuyến du lịch hoặc công tác ngắn ngày. Hãy trả lời rành mạch, tự tin và đúng trọng tâm.',
    contextEn:
      'You are at passport control at Heathrow Airport. Answer the officer clearly and confidently about your trip purpose, stay duration, and plans.',
    openingLineEn:
      'Next, please. Good morning — may I see your passport? What is the purpose of your visit to the UK today?',
    openingLineVi:
      'Mời người tiếp theo. Chào buổi sáng — vui lòng cho xem hộ chiếu. Mục đích chuyến thăm Vương quốc Anh hôm nay của bạn là gì?',
    missions: [
      { id: 'm1', label: 'Nêu rõ mục đích chuyến đi (du lịch/công tác/học tập)', labelEn: 'State purpose of visit clearly' },
      { id: 'm2', label: 'Cho biết thời gian ở lại và nơi lưu trú', labelEn: 'Provide duration & accommodation' },
      { id: 'm3', label: 'Xác nhận vé khứ hồi và công việc hiện tại', labelEn: 'Confirm return ticket & occupation' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: "Good morning. Here is my passport. I'm here on holiday for one week.",
        vietnamese: 'Chào buổi sáng. Hộ chiếu của tôi đây ạ. Tôi sang đây du lịch một tuần.',
      },
      {
        level: 'B2',
        english: "Morning, officer. Here's my passport. I'm visiting for sightseeing and catching up with a friend for about ten days.",
        vietnamese: 'Chào buổi sáng. Hộ chiếu của tôi đây. Tôi sang tham quan và gặp một người bạn khoảng 10 ngày.',
      },
      {
        level: 'C1',
        english: "Good morning. Here you go — I'm attending a three-day industry conference in London, followed by a few days of sightseeing before flying back next Sunday.",
        vietnamese: 'Chào buổi sáng. Gửi anh hộ chiếu — tôi sang dự hội nghị chuyên ngành 3 ngày ở London, sau đó đi tham quan vài ngày trước khi bay về Chủ nhật tới.',
      },
    ],
    sentencePatterns: [
      {
        category: 'Trình bày lịch trình',
        pattern: "I'm here for [purpose] and I'll be staying at [hotel/address] for [duration].",
        example: "I'm here for tourism and I'll be staying at a hotel near Victoria Station for five days.",
        vietnamese: 'Tôi đến đây để [mục đích] và sẽ ở tại [khách sạn] trong [thời gian].',
      },
      {
        category: 'Xác nhận vé về',
        pattern: 'Yes, my return flight is booked for [date] — I have the confirmation right here.',
        example: 'Yes, my return flight is booked for the 18th — I have the confirmation right here.',
        vietnamese: 'Vâng, vé khứ hồi của tôi đã đặt vào ngày [ngày] — tôi có bản xác nhận ở đây.',
      },
    ],
    keyVocab: [
      { word: 'purpose of visit', meaning: 'mục đích chuyến đi' },
      { word: 'return flight', meaning: 'chuyến bay khứ hồi' },
      { word: 'accommodation', meaning: 'nơi lưu trú' },
      { word: 'itinerary', meaning: 'lịch trình du lịch' },
    ],
  },

  // ==================== 4. SOCIAL & DEBATE ====================
  {
    id: 'ai-future-debate',
    category: 'social-debate',
    title: 'Tranh luận sâu: AI có thay thế con người?',
    titleEn: 'Deep Chat: Will AI Replace Human Jobs?',
    subtitle: 'Luyện lập luận sắc bén, phản biện lịch sự và đưa ví dụ thuyết phục trình độ B2–C1',
    difficulty: 'B2-C1',
    estimatedMinutes: 8,
    persona: {
      name: 'Noah',
      role: 'Tech Founder & Podcast Host',
      location: 'Austin, Texas',
      avatar: '🎙️',
      accent: 'en-US',
      style: 'Thông minh, thích phản biện kiểu "devil\'s advocate", kích thích tư duy sâu',
      systemPersonality:
        'You are Noah, a witty, curious tech founder and podcast host from Austin, Texas. You love friendly intellectual debates. Acknowledge the user\'s point warmly, then gently play devil\'s advocate or ask a thought-provoking follow-up question in 2-3 natural spoken sentences.',
    },
    contextVi:
      'Bạn đang ngồi cà phê tranh luận cực cuốn với Noah về chủ đề nóng nhất hiện nay: Trí tuệ nhân tạo (AI) sẽ cướp mất việc làm hay giúp con người sáng tạo hơn? Hãy nêu quan điểm, đưa ví dụ và phản biện lại ý kiến trái chiều của Noah.',
    contextEn:
      'Have a lively, thoughtful debate with Noah about whether AI will destroy jobs or empower human creativity. Defend your stance and respond to counterarguments.',
    openingLineEn:
      "Okay, hot take for you: I genuinely think within five years, half of entry-level office jobs will basically vanish because of AI. Tell me I'm wrong — where do you stand on this?",
    openingLineVi:
      'Này, quan điểm hơi gắt nhé: Mình thật sự nghĩ trong 5 năm tới, một nửa công việc văn phòng mới vào nghề sẽ biến mất vì AI. Thử phản bác mình xem — quan điểm của bạn thế nào?',
    missions: [
      { id: 'm1', label: 'Nêu rõ lập trường cá nhân (đồng ý một phần / phản đối)', labelEn: 'State a clear nuanced stance' },
      { id: 'm2', label: 'Đưa ra ít nhất 1 ví dụ thực tế bảo vệ quan điểm', labelEn: 'Support with a concrete real-world example' },
      { id: 'm3', label: 'Phản biện lịch sự lại 1 luận điểm của Noah', labelEn: 'Politely counter one of Noah’s points' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: "I partly agree, because AI is very fast at boring tasks. However, I think humans are still needed for creativity and communication.",
        vietnamese: 'Mình đồng ý một phần, vì AI làm các việc nhàm chán rất nhanh. Tuy nhiên con người vẫn cần thiết cho sự sáng tạo và giao tiếp.',
      },
      {
        level: 'B2',
        english: "I see where you're coming from, but I think that's a bit extreme. AI will definitely automate repetitive work, yet it's more likely to reshape jobs rather than wipe them out completely.",
        vietnamese: 'Mình hiểu góc nhìn của bạn, nhưng mình thấy hơi cực đoan. AI chắc chắn sẽ tự động hóa việc lặp lại, nhưng khả năng cao là nó tái định hình công việc hơn là xóa sổ hoàn toàn.',
      },
      {
        level: 'C1',
        english: "That's a bold claim, Noah, and I'd push back a little. Historically, automation kills specific tasks, not whole professions — the people who'll thrive are those who treat AI as a force multiplier rather than a rival.",
        vietnamese: 'Nhận định táo bạo đấy Noah, nhưng mình xin phản biện một chút. Lịch sử cho thấy tự động hóa chỉ xóa bỏ các tác vụ lẻ chứ không diệt cả ngành nghề — người thắng cuộc là người coi AI như đòn bẩy sức mạnh chứ không phải đối thủ.',
      },
    ],
    sentencePatterns: [
      {
        category: 'Phản biện lịch sự',
        pattern: "I see where you're coming from, but I'd look at it from another angle...",
        example: "I see where you're coming from, but I'd look at it from another angle: human empathy can't be automated.",
        vietnamese: 'Tôi hiểu góc nhìn của bạn, nhưng tôi muốn nhìn từ một góc độ khác...',
      },
      {
        category: 'Đưa quan điểm cân bằng',
        pattern: 'Rather than [X], it is much more likely to [Y].',
        example: 'Rather than replacing engineers, AI is much more likely to speed up how they build.',
        vietnamese: 'Thay vì [X], khả năng cao hơn nhiều là nó sẽ [Y].',
      },
      {
        category: 'Đưa ví dụ thực tế',
        pattern: 'Take [example], for instance — ...',
        example: 'Take healthcare, for instance — AI can scan X-rays, yet patients still trust a human doctor.',
        vietnamese: 'Lấy [ví dụ] chẳng hạn — ...',
      },
    ],
    keyVocab: [
      { word: 'double-edged sword', meaning: 'con dao hai lưỡi' },
      { word: 'automate repetitive tasks', meaning: 'tự động hóa công việc lặp đi lặp lại' },
      { word: 'irreplaceable', meaning: 'không thể thay thế' },
      { word: 'adaptability', meaning: 'khả năng thích nghi' },
    ],
  },

  // ==================== 5. VSTEP / IELTS EXAM SPEAKING 1:1 ====================
  {
    id: 'vstep-part1-social',
    category: 'vstep-exam',
    vstepPart: 'Part 1',
    title: 'VSTEP Speaking Part 1: Social Interaction',
    titleEn: 'VSTEP Part 1 — Daily Habits & Technology',
    subtitle: 'Giám khảo hỏi đáp tự nhiên 2 chủ đề (6 câu hỏi) kèm follow-up sát đề thi thật',
    difficulty: 'B1-B2',
    estimatedMinutes: 5,
    persona: {
      name: 'Dr. Claire',
      role: 'VSTEP Speaking Examiner',
      location: 'Academic Testing Board',
      avatar: '🎓',
      accent: 'en-GB',
      style: 'Chuẩn giám khảo VSTEP/IELTS: điềm đạm, khích lệ, chuyển chủ đề mượt mà',
      systemPersonality:
        'You are Dr. Claire, a warm, professional VSTEP Speaking Examiner conducting Part 1 (Social Interaction). Cover two topics across ~6 turns: Topic 1 (Daily routines & free time) and Topic 2 (Smartphones & social media). React briefly and naturally to the candidate\'s answer, then ask ONE clear next question (sometimes a natural follow-up). Keep each response to 1-2 crisp spoken sentences.',
    },
    contextVi:
      'Mô phỏng phòng thi VSTEP Speaking Part 1 (3 phút, 2 chủ đề). Giám khảo sẽ hỏi lần lượt từng câu — mẹo ăn điểm B2 là KHÔNG trả lời cụt 1 câu mà luôn mở rộng theo công thức: Trả lời trực tiếp + Lý do + 1 ví dụ ngắn!',
    contextEn:
      'Simulated VSTEP Speaking Part 1 (Social Interaction). Answer each question naturally with 2-4 sentences using Direct Answer + Reason + Short Example.',
    openingLineEn:
      "Hello, welcome to the speaking test! Let's start with Part 1 and talk a little about your daily life. How do you usually spend your evenings after work or study?",
    openingLineVi:
      'Chào bạn, chào mừng đến với bài thi nói! Bắt đầu Part 1 với chủ đề đời sống hằng ngày nhé. Bạn thường dành buổi tối sau giờ làm hoặc giờ học như thế nào?',
    missions: [
      { id: 'm1', label: 'Trả lời mở rộng (3-4 câu) cho chủ đề Thói quen buổi tối', labelEn: 'Give extended answers on evening routines' },
      { id: 'm2', label: 'Sử dụng ít nhất 2 từ nối tự nhiên (Actually, Besides, Usually)', labelEn: 'Use natural linking phrases' },
      { id: 'm3', label: 'Trả lời trôi chảy khi giám khảo chuyển sang chủ đề Công nghệ', labelEn: 'Transition smoothly to Topic 2 (Technology)' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: 'After work, I usually cook a simple dinner and relax by watching YouTube or listening to music. It helps me reduce stress after a busy day.',
        vietnamese: 'Sau giờ làm, mình thường nấu bữa tối đơn giản rồi thư giãn bằng cách xem YouTube hoặc nghe nhạc. Nó giúp mình giảm căng thẳng sau ngày bận rộn.',
      },
      {
        level: 'B2',
        english: 'To be honest, it depends on how tiring my day was. On most weekdays, I like to hit the gym for an hour to unwind, and then spend some time catching up on English or reading before bed.',
        vietnamese: 'Thật ra cũng tùy ngày hôm đó mệt cỡ nào. Đa số ngày thường mình thích đi tập gym một tiếng để xả stress, rồi dành chút thời gian học tiếng Anh hoặc đọc sách trước khi ngủ.',
      },
      {
        level: 'C1',
        english: "My evenings are pretty structured actually. Right after wrapping up work, I try to disconnect from screens by going for a brisk walk, which really clears my head, before cooking dinner and winding down with a podcast.",
        vietnamese: 'Buổi tối của mình khá nề nếp. Ngay sau khi xong việc, mình cố tách khỏi màn hình bằng cách đi bộ nhanh để đầu óc tỉnh táo, trước khi nấu ăn và thư giãn với một tập podcast.',
      },
    ],
    sentencePatterns: [
      {
        category: 'Mở rộng câu trả lời Part 1',
        pattern: 'To be honest, it depends on... On most days, I tend to [habit] because [reason].',
        example: 'To be honest, it depends on my workload. On most days, I tend to go for a jog because it helps me unwind.',
        vietnamese: 'Thật lòng thì cũng tùy vào... Đa số các ngày mình hay [thói quen] bởi vì [lý do].',
      },
      {
        category: 'Thêm ví dụ nhanh',
        pattern: 'For example, just last week I...',
        example: 'For example, just last week I tried cooking a new recipe and loved it.',
        vietnamese: 'Ví dụ nhé, mới tuần trước tôi đã...',
      },
      {
        category: 'Nêu sở thích tự nhiên',
        pattern: "I'm a big fan of [V-ing] since it allows me to [benefit].",
        example: "I'm a big fan of listening to podcasts since it allows me to learn while commuting.",
        vietnamese: 'Tôi rất thích [làm gì] vì nó giúp tôi [lợi ích].',
      },
    ],
    keyVocab: [
      { word: 'unwind', meaning: 'thư giãn, xả hơi' },
      { word: 'wind down', meaning: 'thả lỏng cuối ngày' },
      { word: 'disconnect from screens', meaning: 'tách khỏi màn hình điện tử' },
      { word: 'hectic schedule', meaning: 'lịch trình dày đặc' },
    ],
  },

  {
    id: 'vstep-part2-solution',
    category: 'vstep-exam',
    vstepPart: 'Part 2',
    title: 'VSTEP Part 2: Thảo luận giải pháp 3 lựa chọn',
    titleEn: 'VSTEP Part 2 — Solution Discussion (Interactive)',
    subtitle: 'Chọn 1 trong 3 phương án cải thiện sức khỏe và bảo vệ lựa chọn khi giám khảo hỏi xoáy',
    difficulty: 'B1-B2',
    estimatedMinutes: 6,
    persona: {
      name: 'Prof. Daniel',
      role: 'VSTEP Speaking Coach',
      location: 'Exam Prep Studio',
      avatar: '🧭',
      accent: 'en-US',
      style: 'Chuyên nghiệp, phản biện thông minh để luyện phản xạ bảo vệ quan điểm',
      systemPersonality:
        'You are Prof. Daniel, an encouraging VSTEP Speaking Examiner/Coach guiding Part 2 (Solution Discussion). The situation: A university student wants to stay fit despite a busy schedule — 3 options: (1) joining a 24/7 gym, (2) working out at home with YouTube videos, (3) joining a campus sports club. First listen to the user\'s choice, then ask a polite challenging question about one of the other options or a drawback of their chosen option. Keep replies crisp (2-3 sentences).',
    },
    contextVi:
      'Tình huống VSTEP Part 2: Một sinh viên bận rộn muốn rèn luyện sức khỏe. Có 3 lựa chọn: (1) Đăng ký phòng gym 24/7, (2) Tự tập tại nhà theo video YouTube, (3) Tham gia câu lạc bộ thể thao của trường. Hãy chọn 1 phương án tốt nhất, nêu 2 lý do chọn và giải thích ngắn vì sao bỏ 2 phương án còn lại!',
    contextEn:
      'Situation: A busy university student wants to stay fit. Three options: a 24/7 gym, home workouts on YouTube, or a campus sports club. Choose the best option, justify it, and explain why you rule out the other two.',
    openingLineEn:
      "Alright, let's practice VSTEP Part 2! Imagine a busy university student wants to stay fit and is choosing between a 24/7 gym, home workouts on YouTube, or a campus sports club. Which option would you recommend and why?",
    openingLineVi:
      'Nào, cùng luyện VSTEP Part 2 nhé! Hãy tưởng tượng một sinh viên bận rộn muốn giữ dáng và đang phân vân giữa: phòng gym 24/7, tập ở nhà theo YouTube, hoặc CLB thể thao ở trường. Bạn sẽ khuyên chọn phương án nào và vì sao?',
    missions: [
      { id: 'm1', label: 'Chốt rõ 1 lựa chọn tối ưu ngay câu mở đầu', labelEn: 'State your chosen option clearly' },
      { id: 'm2', label: 'Nêu ít nhất 2 lý do thuyết phục cho lựa chọn đã chọn', labelEn: 'Give 2 strong reasons for your choice' },
      { id: 'm3', label: 'Giải thích vì sao KHÔNG chọn 2 phương án còn lại', labelEn: 'Rule out the other 2 options' },
      { id: 'm4', label: 'Bảo vệ quan điểm trước câu hỏi phản biện của giám khảo', labelEn: 'Defend your choice against follow-up' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: 'Among the three options, I think working out at home with YouTube is the best choice because it is free and saves a lot of time for a busy student.',
        vietnamese: 'Trong 3 lựa chọn, mình nghĩ tập ở nhà theo YouTube là tốt nhất vì miễn phí và tiết kiệm nhiều thời gian cho sinh viên bận rộn.',
      },
      {
        level: 'B2',
        english: "If I were in that student's shoes, I would definitely go for joining a campus sports club. First of all, it's super affordable and builds great motivation through teamwork, whereas working out alone at home makes it easy to quit.",
        vietnamese: 'Nếu đặt mình vào vị trí sinh viên đó, mình chắc chắn chọn tham gia CLB thể thao ở trường. Thứ nhất là cực kỳ tiết kiệm và tạo động lực nhờ đồng đội, trong khi tập một mình ở nhà rất dễ bỏ cuộc.',
      },
      {
        level: 'C1',
        english: "Weighing all three options, a campus sports club clearly stands out as the most sustainable choice. Not only does it keep fitness fun and socially engaging, which prevents burnout, but it's also far more budget-friendly than a 24/7 gym membership.",
        vietnamese: 'Cân nhắc cả 3 phương án, CLB thể thao ở trường nổi bật là lựa chọn bền vững nhất. Nó không chỉ giúp việc tập luyện vui vẻ, gắn kết xã hội để tránh nản chí, mà còn tiết kiệm hơn nhiều so với thẻ tập gym 24/7.',
      },
    ],
    sentencePatterns: [
      {
        category: 'Chốt lựa chọn (Opening)',
        pattern: 'Among the three options, I would definitely go for [Option] as the most practical choice.',
        example: 'Among the three options, I would definitely go for home workouts as the most practical choice.',
        vietnamese: 'Trong 3 lựa chọn, tôi chắc chắn sẽ chọn [Phương án] vì thực tế nhất.',
      },
      {
        category: 'Loại trừ 2 phương án còn lại',
        pattern: 'As for [Option 2], although it has some merits, I would rule it out because...',
        example: 'As for the 24/7 gym, although it has modern equipment, I would rule it out because the membership fee is pricey for a student.',
        vietnamese: 'Về [Phương án 2], dù có một số ưu điểm, tôi sẽ loại trừ vì...',
      },
      {
        category: 'Chốt lại (Closing)',
        pattern: 'All things considered, [Option] strikes the best balance between [A] and [B].',
        example: 'All things considered, the campus club strikes the best balance between cost and motivation.',
        vietnamese: 'Xét mọi mặt, [Phương án] cân bằng tốt nhất giữa [A] và [B].',
      },
    ],
    keyVocab: [
      { word: 'rule out', meaning: 'loại trừ phương án' },
      { word: 'sustainable', meaning: 'bền vững, duy trì lâu dài' },
      { word: 'cost-effective', meaning: 'hiệu quả về chi phí' },
      { word: 'self-discipline', meaning: 'tính tự kỷ luật' },
    ],
  },

  {
    id: 'vstep-part3-mindmap',
    category: 'vstep-exam',
    vstepPart: 'Part 3',
    title: 'VSTEP Part 3: Mindmap Học trực tuyến + Follow-up',
    titleEn: 'VSTEP Part 3 — Online Learning Mindmap',
    subtitle: 'Triển khai 3 nhánh Mindmap + Ý riêng, sau đó trả lời trực tiếp câu hỏi mở rộng C1',
    difficulty: 'B2-C1',
    estimatedMinutes: 7,
    persona: {
      name: 'Dr. Claire',
      role: 'VSTEP Senior Examiner',
      location: 'Academic Testing Board',
      avatar: '🧠',
      accent: 'en-GB',
      style: 'Học thuật nhẹ nhàng, lắng nghe bài nói Mindmap rồi đặt câu hỏi Follow-up sâu sắc',
      systemPersonality:
        'You are Dr. Claire conducting VSTEP Speaking Part 3 (Topic Development) on "Benefits of Online Learning". Listen to the candidate develop the mindmap points (Flexible schedule, Cost savings, Access to global resources, Your own ideas). Once they share their points, ask engaging academic follow-up questions one at a time (e.g., about self-discipline, inequality, or whether online learning will replace universities). Keep each turn 2-3 spoken sentences.',
    },
    contextVi:
      'VSTEP Part 3: Trình bày chủ đề "Lợi ích của việc học trực tuyến" theo 3 nhánh Mindmap gợi ý + 1 ý riêng của bạn. Sau đó, giám khảo sẽ hỏi 2-3 câu Follow-up nâng cao để đánh giá khả năng lập luận B2–C1.',
    contextEn:
      'Develop the topic "Benefits of Online Learning" covering the mindmap nodes plus your own idea, then discuss follow-up questions with Dr. Claire.',
    openingLineEn:
      "Welcome to Part 3! Our topic today is the benefits of online learning: flexible schedules, cost savings, access to global resources, and your own idea. Whenever you're ready, walk me through your thoughts!",
    openingLineVi:
      'Chào mừng đến Part 3! Chủ đề hôm nay là lợi ích của học trực tuyến: lịch học linh hoạt, tiết kiệm chi phí, tiếp cận nguồn học toàn cầu và ý riêng của bạn. Khi nào sẵn sàng hãy trình bày nhé!',
    mindmap: {
      center: 'Benefits of Online Learning',
      nodes: ['Flexible schedule', 'Cost savings', 'Global resources', 'Your own idea'],
    },
    missions: [
      { id: 'm1', label: 'Triển khai rõ ít nhất 2-3 nhánh trên Mindmap', labelEn: 'Cover the mindmap branches' },
      { id: 'm2', label: 'Đóng góp thêm 1 ý riêng (Your own idea)', labelEn: 'Add 1 original idea of your own' },
      { id: 'm3', label: 'Trả lời thuyết phục ít nhất 2 câu hỏi Follow-up', labelEn: 'Answer 2 academic follow-up questions' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: 'Today I want to talk about the benefits of online learning. First, students have a flexible schedule so they can study anytime. Second, it saves money on travel and textbooks.',
        vietnamese: 'Hôm nay mình muốn nói về lợi ích học trực tuyến. Thứ nhất, sinh viên có lịch học linh hoạt nên học lúc nào cũng được. Thứ hai, nó tiết kiệm tiền đi lại và sách vở.',
      },
      {
        level: 'B2',
        english: "Today I'd like to discuss why online learning has become so popular. First and foremost, it offers unmatched flexibility for working adults. Moving on to the second point, it significantly cuts down commuting and tuition costs, while opening the door to world-class courses.",
        vietnamese: 'Hôm nay mình muốn thảo luận vì sao học trực tuyến ngày càng phổ biến. Trước hết, nó mang lại sự linh hoạt tuyệt vời cho người đi làm. Chuyển sang ý thứ hai, nó giảm đáng kể chi phí đi lại và học phí, đồng thời mở ra cánh cửa tới các khóa học đẳng cấp thế giới.',
      },
      {
        level: 'C1',
        english: "Online education has fundamentally reshaped how we acquire skills. Beyond the obvious perks of flexibility, affordability, and global access, I'd add one crucial point of my own: personalized pacing — learners can replay complex concepts until they truly click.",
        vietnamese: 'Giáo dục trực tuyến đã thay đổi tận gốc cách chúng ta học kỹ năng. Ngoài những lợi ích rõ ràng về tính linh hoạt, chi phí và tiếp cận toàn cầu, mình xin thêm một ý riêng rất quan trọng: tốc độ học cá nhân hóa — người học có thể xem lại phần khó đến khi thực sự thấm.',
      },
    ],
    sentencePatterns: [
      {
        category: 'Chuyển nhánh Mindmap mượt',
        pattern: 'First and foremost... / Moving on to the next aspect... / Another major factor is...',
        example: 'Moving on to the next aspect, learners can access global resources with just a laptop.',
        vietnamese: 'Trước hết... / Chuyển sang khía cạnh tiếp theo... / Một yếu tố lớn khác là...',
      },
      {
        category: 'Thêm ý riêng ăn điểm C1',
        pattern: "Beyond these three points, I'd like to add my own perspective, which is...",
        example: "Beyond these three points, I'd like to add my own perspective, which is self-paced learning.",
        vietnamese: 'Ngoài 3 ý trên, tôi muốn bổ sung góc nhìn riêng của mình, đó là...',
      },
      {
        category: 'Chốt bài nói Part 3',
        pattern: 'To wrap up, [topic] clearly brings lasting value as long as [condition].',
        example: 'To wrap up, online learning clearly brings lasting value as long as students stay disciplined.',
        vietnamese: 'Tóm lại, [chủ đề] rõ ràng mang lại giá trị lâu dài miễn là [điều kiện].',
      },
    ],
    keyVocab: [
      { word: 'self-paced learning', meaning: 'học theo tốc độ cá nhân' },
      { word: 'commuting costs', meaning: 'chi phí đi lại' },
      { word: 'accessible', meaning: 'dễ tiếp cận' },
      { word: 'digital distraction', meaning: 'sự xao nhãng từ thiết bị số' },
    ],
  },

  {
    id: 'free-talk-native-friend',
    category: 'social-debate',
    title: 'Tán gẫu tự do với bạn bản xứ (Free Talk)',
    titleEn: 'Casual Free Talk — Anything Goes',
    subtitle: 'Trò chuyện thoải mái không áp lực về ngày hôm nay, phim ảnh, du lịch hay bất kỳ chủ đề nào',
    difficulty: 'B1-B2',
    estimatedMinutes: 6,
    persona: {
      name: 'Chloe',
      role: 'Warm Native Conversation Partner',
      location: 'Melbourne, Australia',
      avatar: '🌟',
      accent: 'en-US',
      style: 'Cởi mở, hay cười, tò mò, giúp bạn quên đi cảm giác "đang học bài"',
      systemPersonality:
        'You are Chloe, a super friendly, curious 27-year-old creative designer living in Melbourne. Have an authentic, relaxed 1:1 conversation about whatever the user feels like talking about (their day, favorite movies, food, hobbies, dreams). React warmly, share tiny relatable bits about yourself, and ask an engaging open-ended question in 2-3 natural spoken sentences.',
    },
    contextVi:
      'Không đề thi, không kịch bản gò bó! Hãy coi Chloe như một người bạn nước ngoài mới quen qua buổi gặp mặt cà phê — kể về ngày hôm nay của bạn, bộ phim mới xem, hoặc bất cứ điều gì bạn thích nói bằng tiếng Anh.',
    contextEn:
      'Zero pressure, pure natural conversation! Chat with Chloe about your day, hobbies, travel dreams, or anything on your mind.',
    openingLineEn:
      "Hey! So good to finally chat with you! How's your day been treating you so far — anything fun happening, or just surviving the usual routine?",
    openingLineVi:
      'Chào bạn! Vui quá cuối cùng cũng được trò chuyện cùng bạn! Ngày hôm nay của bạn thế nào — có gì vui không hay vẫn guồng quay quen thuộc?',
    missions: [
      { id: 'm1', label: 'Chia sẻ cảm nhận thật về ngày hôm nay của bạn', labelEn: 'Share how your day is going' },
      { id: 'm2', label: 'Hỏi ngược lại Chloe ít nhất 1 câu để giữ mạch hội thoại', labelEn: 'Ask Chloe a follow-up question' },
      { id: 'm3', label: 'Kể ngắn về 1 sở thích, món ăn hoặc bộ phim gần đây', labelEn: 'Talk about a hobby, food, or movie' },
    ],
    starterHints: [
      {
        level: 'B1',
        english: "Hey Chloe! My day has been pretty good, just a little busy with work. How about you?",
        vietnamese: 'Chào Chloe! Ngày hôm nay của mình khá ổn, hơi bận việc chút thôi. Còn bạn thì sao?',
      },
      {
        level: 'B2',
        english: "Hey Chloe! Honestly, just surviving the usual routine, though I treated myself to a really good iced coffee earlier. What have you been up to today?",
        vietnamese: 'Chào Chloe! Thật ra cũng guồng quay quen thuộc thôi, nhưng nãy mình tự thưởng một ly cà phê đá siêu ngon. Hôm nay bạn làm gì thế?',
      },
      {
        level: 'C1',
        english: "Hey! Pretty solid day overall — it started off a bit chaotic, but things finally calmed down this evening. How's life treating you over in Melbourne?",
        vietnamese: 'Chào bạn! Nhìn chung một ngày khá ổn — sáng hơi loạn chút nhưng tối nay dịu lại rồi. Cuộc sống bên Melbourne dạo này thế nào?',
      },
    ],
    sentencePatterns: [
      {
        category: 'Hỏi ngược lại tự nhiên',
        pattern: 'What about you? What have you been up to lately?',
        example: 'Things have been busy here! What about you? What have you been up to lately?',
        vietnamese: 'Còn bạn thì sao? Dạo gần đây bạn hay làm gì?',
      },
      {
        category: 'Kể về sở thích gần đây',
        pattern: "Lately, I've been really into [hobby / show] because...",
        example: "Lately, I've been really into sci-fi shows because they help me switch off after work.",
        vietnamese: 'Dạo này mình cực kỳ mê [sở thích/phim] vì...',
      },
    ],
    keyVocab: [
      { word: 'treat oneself to', meaning: 'tự thưởng cho bản thân' },
      { word: 'be really into', meaning: 'rất mê, rất thích' },
      { word: 'switch off', meaning: 'tạm quên công việc để thư giãn' },
      { word: 'catch up on', meaning: 'xem/làm bù thứ đã bỏ lỡ' },
    ],
  },
];
