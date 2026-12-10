# 스텔라 듀얼

`npm install` → `npm run dev` → [로컬 게임](http://localhost:5189/).
`npm test`는 카드 데이터와 규칙을 검사하고, `npm run build`는 브라우저용 파일을 `dist/`에 만듭니다.

- `src/pages/`: 메인·엑셀 0.7 카드 화면 및 이전 테스트 페이지
- `src/views/`: 화면 이벤트, 카드 표시, 배틀 연출
- `src/game/data/`: 엑셀 카드 데이터
- `src/game/core/`, `src/game/effects/`: 결투 규칙과 카드 효과
- `src/styles/`: SCSS 원본. 브라우저에는 컴파일된 CSS만 전달
- `public/art/`: 카드 일러스트
- `tests/`: 게임 규칙·엑셀 데이터 회귀 테스트
- `archive/`: 이전 단일 HTML과 편집 전 사본. 로컬 서버에서 제공하지 않음
