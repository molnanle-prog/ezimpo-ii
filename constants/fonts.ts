export interface FontMetadata {
  id: string;
  name: string;
  fileName: string;
  boldFileName?: string;
  description: string;
}

export const PROFESSIONAL_FONTS: FontMetadata[] = [
  {
    id: 'NotoSansKR',
    name: '노토산스 (표준 한글)',
    fileName: 'NotoSansKR-Regular.ttf',
    boldFileName: 'NotoSansKR-Bold.ttf',
    description: '가장 표준적이고 깨끗한 가독성을 제공합니다.'
  },
  {
    id: 'Pretendard',
    name: '프리텐다드 (본문용)',
    fileName: 'Pretendard-Regular.ttf',
    boldFileName: 'Pretendard-Bold.ttf',
    description: '최신 트렌드의 유려한 디자인 폰트입니다.'
  },
  {
    id: 'NanumSquare',
    name: '나눔스퀘어 (본문/강조)',
    fileName: 'NanumSquare-R.ttf',
    boldFileName: 'NanumSquare-B.ttf',
    description: '직선적인 느낌의 깔끔한 본문/제목용 서체입니다.'
  },
  {
    id: 'NanumGothic',
    name: '나눔고딕 (표준 고딕)',
    fileName: 'NanumGothic-Light.ttf',
    boldFileName: 'NanumGothic-Bold.ttf',
    description: '가장 대중적이고 친숙한 고딕 서체입니다.'
  },
  {
    id: 'SpoqaHanSansNeo',
    name: '스포카 한 산스',
    fileName: 'SpoqaHanSansNeo-Regular.ttf',
    boldFileName: 'SpoqaHanSansNeo-Bold.ttf',
    description: '(두꺼운) 가독성과 힘있는 서체 디자인을 제공합니다.'
  },
  {
    id: 'GmarketSans',
    name: 'G마켓 산스 (제목용)',
    fileName: 'GmarketSansTTF-Medium.ttf',
    boldFileName: 'GmarketSansTTF-Bold.ttf',
    description: '티켓이나 제목 등 강조가 필요한 곳에 적합합니다.'
  },
  {
    id: 'NanumMyeongjo',
    name: '나눔명조 (세리프)',
    fileName: 'NanumMyeongjo.ttf',
    boldFileName: 'NanumMyeongjo-Bold.ttf',
    description: '클래식하고 고급스러운 느낌의 서체입니다.'
  },
  {
    id: 'RobotoMono',
    name: '로보토 모노 (넘버링)',
    fileName: 'RobotoMono-Regular.ttf',
    boldFileName: 'RobotoMono-Bold.ttf',
    description: '숫자 정렬이 완벽한 가변 데이터 전용 서체입니다.'
  }
];

export const DEFAULT_FONT_ID = 'NotoSansKR';