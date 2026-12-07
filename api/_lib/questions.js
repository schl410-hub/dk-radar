/* 오늘의 질문 50문항 뱅크 (v3.34.0)
 *
 * 서버는 '몇 번째 질문인지'만 정하고, 문구는 앱 i18n(fc.q1~fc.q50)이 10개국어로 그립니다.
 * 여기 문구는 (1) 날짜별 질문 스냅샷 (2) 관리자 하루하루 기록의 한국어 표시에 씁니다.
 *
 *  태그   A 공통 32 · S 시즌 9 · O 비시즌 9
 *  풀     비시즌 = A+O 41 · 시즌 = A+S 41  → 어느 계절에도 41일간 같은 질문이 다시 나오지 않습니다.
 *  50은 7의 배수가 아니라 요일 회전(매주 같은 요일에 같은 질문)도 깨집니다.
 *  기준일 2026-12-03(index 0) → 2026-12-06 은 index 3 = Q4 (기존 7일 로테이션의 오늘 질문 유지)
 *  {year}/{nextYear} 는 그날의 연도로, {name} 은 선수 이름으로 바꿔 씁니다.
 */
const EPOCH = '2026-12-03';
const TOTAL = 50;

const BANK = [
  {
    "no": 1,
    "tag": "A",
    "ko": "{name}에게 오늘 가장 해 주고 싶은 말은?",
    "hints": [
      {
        "label": "🏆 기억에 남는 순간",
        "fill": "지금도 기억에 남는 순간이 있어요."
      },
      {
        "label": "💙 오늘 하고 싶은 말",
        "fill": "오늘은 꼭 이 말을 해 주고 싶어요."
      },
      {
        "label": "🔥 다음 경기 화이팅",
        "fill": "다음 경기도 끝까지 응원할게요."
      }
    ]
  },
  {
    "no": 2,
    "tag": "A",
    "ko": "{name} 덕분에 웃었던 순간이 있나요?",
    "hints": [
      {
        "label": "😆 방송에서 웃긴 장면",
        "fill": "방송에서 그 장면을 보고 한참 웃었어요."
      },
      {
        "label": "🏆 역전 승리",
        "fill": "지난 경기 역전 순간에 소리 질렀어요."
      },
      {
        "label": "📣 인터뷰 한마디",
        "fill": "인터뷰에서 한 말이 오래 남았어요."
      }
    ]
  },
  {
    "no": 3,
    "tag": "A",
    "ko": "{name}의 어떤 플레이가 가장 좋아요?",
    "hints": [
      {
        "label": "⚔️ 1:1 라인전",
        "fill": "라인전에서 밀리지 않는 모습이 제일 좋아요."
      },
      {
        "label": "💥 한타 이니시",
        "fill": "한타를 여는 판단이 정말 좋아요."
      },
      {
        "label": "🛡️ 끝까지 버티는 집중력",
        "fill": "끝까지 집중력을 놓지 않는 게 좋아요."
      }
    ]
  },
  {
    "no": 4,
    "tag": "A",
    "ko": "{name}에게 바라는 소원이 있다면?",
    "hints": [
      {
        "label": "🏆 우승 트로피",
        "fill": "올해는 꼭 우승 트로피를 들었으면 해요."
      },
      {
        "label": "💚 건강한 한 해",
        "fill": "다치지 않고 건강하게 오래 뛰었으면 해요."
      },
      {
        "label": "🤝 오래오래 함께",
        "fill": "오래오래 함께할 수 있으면 좋겠어요."
      }
    ]
  },
  {
    "no": 5,
    "tag": "A",
    "ko": "{name}{wa} 함께 기억하고 싶은 하루는?",
    "hints": [
      {
        "label": "🌙 늦은 밤 경기",
        "fill": "늦은 밤까지 함께 본 경기가 생각나요."
      },
      {
        "label": "🎉 첫 우승의 날",
        "fill": "첫 우승을 함께 본 그날이 아직도 생생해요."
      },
      {
        "label": "✈️ 팬미팅 날",
        "fill": "팬미팅에서 인사했던 날을 기억해요."
      }
    ]
  },
  {
    "no": 6,
    "tag": "A",
    "ko": "{name}에게 처음 마음이 간 순간은?",
    "hints": [
      {
        "label": "✨ 데뷔 무대",
        "fill": "데뷔 무대를 처음 봤을 때부터 좋아했어요."
      },
      {
        "label": "🔥 첫 캐리 경기",
        "fill": "처음 캐리를 하던 경기에 마음이 갔어요."
      },
      {
        "label": "💬 한마디 인터뷰",
        "fill": "인터뷰 한마디에 마음이 갔어요."
      }
    ]
  },
  {
    "no": 7,
    "tag": "S",
    "ko": "{name}에게 {year} 시즌 마지막 인사를 남긴다면?",
    "hints": [
      {
        "label": "🙌 수고했어요",
        "fill": "{year} 시즌 정말 수고했어요."
      },
      {
        "label": "💙 다음 시즌도 함께",
        "fill": "다음 시즌에도 함께할게요."
      },
      {
        "label": "📮 고맙다는 말",
        "fill": "하고 싶은 말은 하나예요, 고맙습니다."
      }
    ]
  },
  {
    "no": 8,
    "tag": "A",
    "ko": "{name}의 오늘 하루는 어땠으면 좋겠어요?",
    "hints": [
      {
        "label": "☀️ 편안한 하루",
        "fill": "오늘은 마음 편한 하루였으면 해요."
      },
      {
        "label": "🎮 신나게 게임하는 하루",
        "fill": "오늘은 신나게 게임하는 하루였으면 해요."
      },
      {
        "label": "🍚 맛있는 한 끼",
        "fill": "맛있는 거 많이 먹는 하루였으면 해요."
      }
    ]
  },
  {
    "no": 9,
    "tag": "A",
    "ko": "{name}에게 가장 고마웠던 순간은?",
    "hints": [
      {
        "label": "🌙 힘들 때 버텨준 경기",
        "fill": "힘들 때 끝까지 버텨준 경기가 고마웠어요."
      },
      {
        "label": "💬 팬을 챙긴 한마디",
        "fill": "팬들을 챙겨주던 말이 고마웠어요."
      },
      {
        "label": "🎁 깜짝 소식",
        "fill": "깜짝 소식으로 기쁘게 해줘서 고마웠어요."
      }
    ]
  },
  {
    "no": 10,
    "tag": "A",
    "ko": "{name}에게 배우고 싶은 점은?",
    "hints": [
      {
        "label": "🧠 한타 판단",
        "fill": "한타를 여는 판단이 정말 부러워요."
      },
      {
        "label": "💪 꾸준함",
        "fill": "오래 꾸준히 해 오는 모습이 부러워요."
      },
      {
        "label": "😄 밝은 에너지",
        "fill": "늘 밝은 에너지가 부러워요."
      }
    ]
  },
  {
    "no": 11,
    "tag": "A",
    "ko": "{name}의 어떤 표정이 가장 좋아요?",
    "hints": [
      {
        "label": "😊 활짝 웃는 얼굴",
        "fill": "활짝 웃는 얼굴이 제일 좋아요."
      },
      {
        "label": "😤 승리 직후 표정",
        "fill": "이기고 나서의 표정이 제일 좋아요."
      },
      {
        "label": "😌 집중하는 얼굴",
        "fill": "게임에 집중하는 얼굴이 제일 좋아요."
      }
    ]
  },
  {
    "no": 12,
    "tag": "A",
    "ko": "{name}의 어떤 순간에 가장 마음이 놓였나요?",
    "hints": [
      {
        "label": "🌙 무사히 끝난 경기",
        "fill": "끝까지 무사히 끝난 경기를 보고 마음이 놓였어요."
      },
      {
        "label": "💬 다정한 한마디",
        "fill": "다정한 한마디에 마음이 놓였어요."
      },
      {
        "label": "🎧 오래 켜 둔 방송",
        "fill": "오래 켜 두고 듣는 방송이 편안해요."
      }
    ]
  },
  {
    "no": 13,
    "tag": "A",
    "ko": "{name}에게 듣고 싶은 말이 있나요?",
    "hints": [
      {
        "label": "💬 “잘하고 있어”",
        "fill": "“잘하고 있어”라는 말을 듣고 싶어요."
      },
      {
        "label": "📮 “고마워”",
        "fill": "“고마워”라는 말을 듣고 싶어요."
      },
      {
        "label": "😆 “또 보자”",
        "fill": "“또 보자”는 말을 듣고 싶어요."
      }
    ]
  },
  {
    "no": 14,
    "tag": "A",
    "ko": "{name}에게 작은 부탁을 하나 한다면?",
    "hints": [
      {
        "label": "📸 셀카 한 장",
        "fill": "셀카 한 장만 남겨 주세요."
      },
      {
        "label": "🎙️ 방송 자주",
        "fill": "방송 자주 켜 주세요."
      },
      {
        "label": "💌 가끔 인사",
        "fill": "가끔 한마디 인사 남겨 주세요."
      }
    ]
  },
  {
    "no": 15,
    "tag": "A",
    "ko": "{name}의 어떤 모습을 더 보고 싶나요?",
    "hints": [
      {
        "label": "🎮 공식 경기 무대",
        "fill": "공식 경기 무대에 서는 모습을 더 보고 싶어요."
      },
      {
        "label": "🎙️ 편한 방송",
        "fill": "편하게 방송하는 모습을 더 보고 싶어요."
      },
      {
        "label": "🤝 팀과 함께하는 시간",
        "fill": "팀과 함께하는 시간을 더 보고 싶어요."
      }
    ]
  },
  {
    "no": 16,
    "tag": "A",
    "ko": "{name}에게 전하고 싶은 오늘의 안부는?",
    "hints": [
      {
        "label": "💙 잘 지냈어요?",
        "fill": "오늘 하루 잘 지냈어요?"
      },
      {
        "label": "☕ 커피 한 잔",
        "fill": "잠깐이라도 커피 한 잔 하세요."
      },
      {
        "label": "🌙 푹 쉬세요",
        "fill": "오늘은 푹 쉬세요."
      }
    ]
  },
  {
    "no": 17,
    "tag": "A",
    "ko": "{name}{ga} 알아줬으면 하는 노력은?",
    "hints": [
      {
        "label": "🕹️ 보이지 않는 연습",
        "fill": "보이지 않는 곳에서의 연습을 알아요."
      },
      {
        "label": "🧩 팀을 위한 맞춤",
        "fill": "팀을 위해 맞춰 주는 모습을 알아요."
      },
      {
        "label": "🌱 조용한 성장",
        "fill": "조용히 성장해 온 시간을 알아요."
      }
    ]
  },
  {
    "no": 18,
    "tag": "A",
    "ko": "{name}{wa} 함께 있고 싶은 순간은?",
    "hints": [
      {
        "label": "🏟️ 경기장에서",
        "fill": "경기장에서 함께 응원하고 싶어요."
      },
      {
        "label": "🖥️ 화면 너머로",
        "fill": "화면 너머로 같이 보고 싶어요."
      },
      {
        "label": "✈️ 팬미팅에서",
        "fill": "팬미팅에서 직접 만나고 싶어요."
      }
    ]
  },
  {
    "no": 19,
    "tag": "O",
    "ko": "{name}에게 {nextYear} 시즌을 미리 응원한다면?",
    "hints": [
      {
        "label": "🏆 우승까지",
        "fill": "{nextYear} 시즌엔 꼭 우승까지 가요."
      },
      {
        "label": "🌱 한 단계 더",
        "fill": "한 단계 더 성장한 모습을 기대할게요."
      },
      {
        "label": "🤝 같은 팀으로",
        "fill": "같은 팀으로 오래 만나고 싶어요."
      }
    ]
  },
  {
    "no": 20,
    "tag": "A",
    "ko": "{name} 덕분에 힘든 날을 버틴 적이 있나요?",
    "hints": [
      {
        "label": "🌙 새벽까지 본 경기",
        "fill": "힘든 날, 새벽까지 경기를 보며 버텼어요."
      },
      {
        "label": "📣 응원 영상",
        "fill": "응원 영상을 다시 보며 버텼어요."
      },
      {
        "label": "💌 남겨 둔 글",
        "fill": "남겨 둔 글을 다시 읽으며 버텼어요."
      }
    ]
  },
  {
    "no": 21,
    "tag": "A",
    "ko": "{name}에게 지금 가장 궁금한 건?",
    "hints": [
      {
        "label": "🎮 다음 챔피언",
        "fill": "다음엔 어떤 챔피언이 나올지 궁금해요."
      },
      {
        "label": "🍚 오늘 메뉴",
        "fill": "오늘은 뭘 먹었는지 궁금해요."
      },
      {
        "label": "🎯 다음 목표",
        "fill": "다음 목표가 무엇인지 궁금해요."
      }
    ]
  },
  {
    "no": 22,
    "tag": "S",
    "ko": "오늘 {name}의 MVP 장면은?",
    "hints": [
      {
        "label": "🗡️ 결정적인 킬",
        "fill": "오늘 그 킬 장면이 제일 멋졌어요."
      },
      {
        "label": "💥 한타 이니시",
        "fill": "한타를 여는 순간에 소리 질렀어요."
      },
      {
        "label": "🛡️ 라인전 우위",
        "fill": "라인전에서 완전히 이겼어요."
      }
    ]
  },
  {
    "no": 23,
    "tag": "S",
    "ko": "다음 경기 {name}에게 한마디?",
    "hints": [
      {
        "label": "🧘 침착하게",
        "fill": "다음 경기는 침착하게 가요."
      },
      {
        "label": "😄 즐기자",
        "fill": "즐기면서 하면 더 잘할 거예요."
      },
      {
        "label": "💪 믿는다",
        "fill": "우리는 믿고 있어요."
      }
    ]
  },
  {
    "no": 24,
    "tag": "S",
    "ko": "오늘 가장 떨린 순간은?",
    "hints": [
      {
        "label": "🌅 초반 교전",
        "fill": "초반 교전에서 심장이 내려앉았어요."
      },
      {
        "label": "💥 한타",
        "fill": "한타가 시작할 때 제일 떨렸어요."
      },
      {
        "label": "🔥 막판",
        "fill": "막판까지 손에 땀을 쥐었어요."
      }
    ]
  },
  {
    "no": 25,
    "tag": "S",
    "ko": "이번 주 {name} 응원 방법은?",
    "hints": [
      {
        "label": "🏟️ 직관",
        "fill": "이번 주는 경기장에 직접 갈게요."
      },
      {
        "label": "🖥️ 생중계",
        "fill": "이번 주는 생중계로 끝까지 볼게요."
      },
      {
        "label": "📺 다시보기",
        "fill": "다시보기로 몇 번이고 볼게요."
      }
    ]
  },
  {
    "no": 26,
    "tag": "S",
    "ko": "{name}의 다음 경기에 기대하는 것은?",
    "hints": [
      {
        "label": "⚔️ 과감한 플레이",
        "fill": "다음 경기엔 과감하게 들어가는 모습을 보고 싶어요."
      },
      {
        "label": "🤝 완벽한 호흡",
        "fill": "팀과 완벽하게 맞는 호흡을 기대해요."
      },
      {
        "label": "🏆 멋진 승리",
        "fill": "다음 경기는 멋지게 이겼으면 해요."
      }
    ]
  },
  {
    "no": 27,
    "tag": "S",
    "ko": "{name}에게 경기 전 보내고 싶은 응원은?",
    "hints": [
      {
        "label": "💪 자신 있게",
        "fill": "자신 있게, 하던 대로 하면 돼요."
      },
      {
        "label": "😄 즐기면서",
        "fill": "즐기면서 하면 결과도 따라올 거예요."
      },
      {
        "label": "🧘 평소처럼",
        "fill": "평소처럼만 하면 충분해요."
      }
    ]
  },
  {
    "no": 28,
    "tag": "S",
    "ko": "{name}{wa} 함께 이루고 싶은 목표는?",
    "hints": [
      {
        "label": "🏟️ 결승 진출",
        "fill": "이번엔 꼭 결승까지 가고 싶어요."
      },
      {
        "label": "🏆 우승",
        "fill": "우승 트로피를 함께 들고 싶어요."
      },
      {
        "label": "🤝 오래 응원하기",
        "fill": "오래오래 함께 응원하고 싶어요."
      }
    ]
  },
  {
    "no": 29,
    "tag": "O",
    "ko": "휴식기 {name}{neun} 뭐 할까?",
    "hints": [
      {
        "label": "🎮 게임",
        "fill": "쉬는 날에도 게임할 것 같아요."
      },
      {
        "label": "✈️ 여행",
        "fill": "푹 쉬러 여행 갔으면 해요."
      },
      {
        "label": "😴 휴식",
        "fill": "아무것도 안 하고 푹 쉬었으면 해요."
      }
    ]
  },
  {
    "no": 30,
    "tag": "O",
    "ko": "{name}에게 겨울 선물을 한다면?",
    "hints": [
      {
        "label": "🧣 따뜻한 옷",
        "fill": "따뜻한 옷 한 벌 선물하고 싶어요."
      },
      {
        "label": "🍫 간식",
        "fill": "달달한 간식 보내고 싶어요."
      },
      {
        "label": "💌 손편지",
        "fill": "손편지 한 장 남기고 싶어요."
      }
    ]
  },
  {
    "no": 31,
    "tag": "O",
    "ko": "{nextYear} {name}의 새 도전은?",
    "hints": [
      {
        "label": "🆕 새 챔피언",
        "fill": "새 챔피언에 도전하는 모습을 보고 싶어요."
      },
      {
        "label": "🎙️ 방송",
        "fill": "방송으로 새로운 모습도 보여 줬으면 해요."
      },
      {
        "label": "✈️ 여행",
        "fill": "가 보지 못한 곳도 다녀왔으면 해요."
      }
    ]
  },
  {
    "no": 32,
    "tag": "O",
    "ko": "{name}에게 어울리는 계절은?",
    "hints": [
      {
        "label": "🌸 봄",
        "fill": "새로 시작하는 봄이 어울려요."
      },
      {
        "label": "☀️ 여름",
        "fill": "뜨거운 여름이 제일 어울려요."
      },
      {
        "label": "❄️ 겨울",
        "fill": "차분한 겨울이 어울려요."
      }
    ]
  },
  {
    "no": 33,
    "tag": "A",
    "ko": "{name}의 매력 한 가지는?",
    "hints": [
      {
        "label": "🎯 실력",
        "fill": "결국엔 실력이 제일 매력이에요."
      },
      {
        "label": "😊 성격",
        "fill": "성격이 참 좋아요."
      },
      {
        "label": "🌫️ 분위기",
        "fill": "말없이도 풍기는 분위기가 좋아요."
      }
    ]
  },
  {
    "no": 34,
    "tag": "A",
    "ko": "{name}{wa} 함께 보고 싶은 풍경은?",
    "hints": [
      {
        "label": "🌊 바다",
        "fill": "언젠가 바다를 함께 보고 싶어요."
      },
      {
        "label": "🌃 야경",
        "fill": "야경을 함께 보고 싶어요."
      },
      {
        "label": "🌸 벚꽃",
        "fill": "벚꽃 필 때 같이 걷고 싶어요."
      }
    ]
  },
  {
    "no": 35,
    "tag": "A",
    "ko": "{name}에게 선물하고 싶은 것은?",
    "hints": [
      {
        "label": "💐 꽃",
        "fill": "꽃 한 다발 선물하고 싶어요."
      },
      {
        "label": "💌 편지",
        "fill": "마음을 담은 편지를 쓰고 싶어요."
      },
      {
        "label": "🍰 맛있는 음식",
        "fill": "맛있는 거 사 주고 싶어요."
      }
    ]
  },
  {
    "no": 36,
    "tag": "A",
    "ko": "{name}의 하루를 응원한다면?",
    "hints": [
      {
        "label": "🍚 맛있는 식사",
        "fill": "오늘은 맛있는 거 꼭 먹었으면 해요."
      },
      {
        "label": "😴 푹 쉬기",
        "fill": "오늘은 푹 쉬었으면 해요."
      },
      {
        "label": "🌤️ 즐거운 하루",
        "fill": "즐거운 하루였으면 해요."
      }
    ]
  },
  {
    "no": 37,
    "tag": "A",
    "ko": "{name}{eul} 한 단어로 표현하면?",
    "hints": [
      {
        "label": "🛡️ 든든",
        "fill": "든든한 사람이에요."
      },
      {
        "label": "✨ 반짝",
        "fill": "늘 반짝이는 사람이에요."
      },
      {
        "label": "🤝 믿음",
        "fill": "믿음이 가는 사람이에요."
      }
    ]
  },
  {
    "no": 38,
    "tag": "A",
    "ko": "팀에 보내는 한 줄은?",
    "hints": [
      {
        "label": "📣 파이팅",
        "fill": "디플러스 기아 파이팅!"
      },
      {
        "label": "💙 고마워",
        "fill": "늘 고맙습니다."
      },
      {
        "label": "❤️ 사랑해",
        "fill": "사랑합니다, 디플러스 기아!"
      }
    ]
  },
  {
    "no": 39,
    "tag": "A",
    "ko": "응원을 시작한 계기는?",
    "hints": [
      {
        "label": "🎮 경기",
        "fill": "경기 하나를 보고 팬이 됐어요."
      },
      {
        "label": "⭐ 선수",
        "fill": "선수 한 명을 보고 팬이 됐어요."
      },
      {
        "label": "👥 친구",
        "fill": "친구 따라 보다가 팬이 됐어요."
      }
    ]
  },
  {
    "no": 40,
    "tag": "A",
    "ko": "좋아하는 팬 문화는?",
    "hints": [
      {
        "label": "🎶 응원가",
        "fill": "경기장에서 응원가 부르는 게 제일 좋아요."
      },
      {
        "label": "📸 인증샷",
        "fill": "인증샷 보는 게 즐거워요."
      },
      {
        "label": "💬 댓글",
        "fill": "서로 응원 댓글 남기는 게 좋아요."
      }
    ]
  },
  {
    "no": 41,
    "tag": "A",
    "ko": "{name}{wa} 하루를 보낸다면?",
    "hints": [
      {
        "label": "🍜 맛집",
        "fill": "맛집 같이 가고 싶어요."
      },
      {
        "label": "🎮 게임",
        "fill": "같이 게임 한 판 하고 싶어요."
      },
      {
        "label": "🚶 산책",
        "fill": "조용히 산책하고 싶어요."
      }
    ]
  },
  {
    "no": 42,
    "tag": "O",
    "ko": "{name}에게 다음 시즌 바라는 것은?",
    "hints": [
      {
        "label": "💚 건강",
        "fill": "건강하게 오래 뛰었으면 해요."
      },
      {
        "label": "🌱 성장",
        "fill": "한 단계 더 성장했으면 해요."
      },
      {
        "label": "🏆 우승",
        "fill": "다음 시즌엔 우승했으면 해요."
      }
    ]
  },
  {
    "no": 43,
    "tag": "O",
    "ko": "{name}에게 연말 인사를 남긴다면?",
    "hints": [
      {
        "label": "🎄 메리 크리스마스",
        "fill": "메리 크리스마스, 좋은 연말 보내요."
      },
      {
        "label": "✨ 좋은 연말",
        "fill": "한 해 잘 마무리하고 좋은 연말 보내요."
      },
      {
        "label": "🌙 내년에도 함께",
        "fill": "내년에도 함께할게요."
      }
    ]
  },
  {
    "no": 44,
    "tag": "O",
    "ko": "{name}의 {year}년을 한 문장으로 돌아본다면?",
    "hints": [
      {
        "label": "🏆 성장한 한 해",
        "fill": "{year}년은 성장한 한 해였어요."
      },
      {
        "label": "💪 버틴 한 해",
        "fill": "{year}년은 끝까지 버틴 한 해였어요."
      },
      {
        "label": "🙂 즐거운 한 해",
        "fill": "{year}년은 즐거운 한 해였어요."
      }
    ]
  },
  {
    "no": 45,
    "tag": "A",
    "ko": "팬으로서 {name}에게 약속하고 싶은 것은?",
    "hints": [
      {
        "label": "🏟️ 직관 한 번",
        "fill": "이번 시즌엔 꼭 한 번 직관 갈게요."
      },
      {
        "label": "💬 매일 응원",
        "fill": "매일 한 줄씩 응원 남길게요."
      },
      {
        "label": "🤝 오래 함께",
        "fill": "오래오래 함께할게요."
      }
    ]
  },
  {
    "no": 46,
    "tag": "A",
    "ko": "{name}의 별명 중에 제일 좋아하는 건?",
    "hints": [
      {
        "label": "🎮 아이디에서 나온 별명",
        "fill": "아이디에서 나온 별명이 제일 좋아요."
      },
      {
        "label": "🏠 이름에서 나온 별명",
        "fill": "이름에서 나온 별명이 제일 좋아요."
      },
      {
        "label": "💬 팬들이 붙인 별명",
        "fill": "팬들이 붙인 별명이 제일 좋아요."
      }
    ]
  },
  {
    "no": 47,
    "tag": "A",
    "ko": "입덕 계기가 된 경기·장면은?",
    "hints": [
      {
        "label": "🏆 첫 우승 경기",
        "fill": "첫 우승 경기를 보고 팬이 됐어요."
      },
      {
        "label": "🔥 캐리하던 경기",
        "fill": "그날의 캐리 장면에 빠져들었어요."
      },
      {
        "label": "📺 첫 직관",
        "fill": "처음 직관한 경기가 입덕 계기였어요."
      }
    ]
  },
  {
    "no": 48,
    "tag": "S",
    "ko": "{name}{eul} 처음 보는 친구에게 딱 한 경기만 추천한다면?",
    "hints": [
      {
        "label": "🏆 결승전",
        "fill": "결승전 한 경기만 보여 주고 싶어요."
      },
      {
        "label": "🔥 명장면 경기",
        "fill": "명장면이 나온 경기를 추천할래요."
      },
      {
        "label": "⚔️ 라이벌전",
        "fill": "라이벌전부터 보여 주고 싶어요."
      }
    ]
  },
  {
    "no": 49,
    "tag": "O",
    "ko": "{name}{ga} '오늘 뭐 해?' 하고 물어본다면 해 주고 싶은 답은?",
    "hints": [
      {
        "label": "🎮 같이 게임",
        "fill": "같이 게임 한 판 어때요?"
      },
      {
        "label": "🍜 맛있는 거",
        "fill": "맛있는 거 먹으러 가요."
      },
      {
        "label": "😴 푹 쉬기",
        "fill": "오늘은 푹 쉬어요."
      }
    ]
  },
  {
    "no": 50,
    "tag": "A",
    "ko": "우리 팀·선수의 '전설의 명장면' 하나만 고른다면?",
    "hints": [
      {
        "label": "🏆 우승 순간",
        "fill": "우승을 확정한 그 순간이요."
      },
      {
        "label": "💥 역전 한타",
        "fill": "역전을 만든 한타 장면이요."
      },
      {
        "label": "🛡️ 끝까지 버틴 경기",
        "fill": "끝까지 버틴 그 경기예요."
      }
    ]
  }
];

const BY_NO = {};
BANK.forEach(function (q) { BY_NO[q.no] = q; });

/* 시즌/비시즌 경계 — LCK 정규 시즌(1~9월)과 비시즌(10~12월) */
function tagFor(date) {
  const m = Number(String(date || '').slice(5, 7)) || 1;
  return (m >= 1 && m <= 9) ? 'S' : 'O';
}

function pools(date) {
  const t = tagFor(date);
  return BANK.filter(function (q) { return q.tag === 'A' || q.tag === t; })
    .map(function (q) { return q.no; });
}

/* YYYY-MM-DD 두 날짜의 차이(일). to - from */
function dayDiff(from, to) {
  const a = Date.parse(String(from || '') + 'T00:00:00Z');
  const b = Date.parse(String(to || '') + 'T00:00:00Z');
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

function yearOf(date) {
  return Number(String(date || '').slice(0, 4)) || new Date().getUTCFullYear();
}

/* 그날의 질문 — { idx, no, key, tag, total, date } */
function questionOf(date) {
  const day = String(date || '');
  const pool = pools(day);
  const n = dayDiff(EPOCH, day);
  const idx = n == null ? 0 : ((n % pool.length) + pool.length) % pool.length;
  const no = pool[idx];
  const entry = BY_NO[no];
  return { idx: idx, no: no, key: 'fc.q' + no, tag: entry.tag, total: TOTAL, date: day };
}

/* 한국어 조사 — 이름 받침에 따라 와/과 · 이/가 · 은/는 · 을/를 (v3.42.0)
 *  받침 있음(도란): 과·이·은·을  /  받침 없음(카나비·스매쉬): 와·가·는·를 */
function hasJong(name) {
  const s = String(name || '').trim();
  if (!s) return false;
  const c = s.charCodeAt(s.length - 1);
  return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
}

/* {name}·{year}·{nextYear} + 조사 치환 — 서버 스냅샷·관리자 표시용 한국어 문구 */
function tokens(text, name, date) {
  const y = yearOf(date);
  const who = name || '선수';
  const jong = hasJong(who);
  return String(text || '')
    .split('{name}').join(who)
    .split('{year}').join(String(y))
    .split('{nextYear}').join(String(y + 1))
    .split('{wa}').join(jong ? '과' : '와')
    .split('{ga}').join(jong ? '이' : '가')
    .split('{neun}').join(jong ? '은' : '는')
    .split('{eul}').join(jong ? '을' : '를');
}

function entryOf(no) { return BY_NO[Number(no)] || null; }

function koOf(no, name, date) {
  const e = entryOf(no);
  return e ? tokens(e.ko, name, date) : '';
}

function hintsOf(no) {
  const e = entryOf(no);
  return e ? e.hints : [];
}

module.exports = {
  EPOCH, TOTAL, BANK, tagFor, pools, questionOf, dayDiff,
  entryOf, koOf, hintsOf, tokens, yearOf, hasJong
};
