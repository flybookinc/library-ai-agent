'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { FreeMode } from 'swiper/modules';
import { getRecommendKeywordsDefault } from '@/lib/recommendKeywords';
import { error } from '@/lib/logger';

// Swiper CSS
import 'swiper/css';
import 'swiper/css/free-mode';

// Custom CSS for responsive swiper with absolute positioning
const swiperStyles = `
  .recommend-keywords-swiper {
    position: absolute !important;
    top: 0 !important;
    left: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
    z-index: 10 !important;
  }
  
  .recommend-keywords-swiper .swiper-wrapper {
    width: 100% !important;
    max-width: 100% !important;
    flex-wrap: nowrap !important;
  }
  
  .recommend-keywords-swiper .swiper-slide {
    width: auto !important;
    max-width: none !important;
    flex-shrink: 0 !important;
  }
  
  @media (max-width: 640px) {
    .recommend-keywords-swiper .swiper-slide {
      margin-right: 6px !important;
    }
  }
`;

// Inject styles
if (typeof document !== 'undefined') {
  const styleSheet = document.createElement('style');
  styleSheet.type = 'text/css';
  styleSheet.innerText = swiperStyles;
  if (!document.head.querySelector('style[data-swiper-keywords]')) {
    styleSheet.setAttribute('data-swiper-keywords', 'true');
    document.head.appendChild(styleSheet);
  }
}

export default function RecommendKeywords({ onKeywordClick }) {
  const [keywords, setKeywords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const containerRef = useRef(null);
  const swiperRef = useRef(null);

  useEffect(() => {
    loadRecommendKeywords();
  }, []); // 빈 의존성 배열로 한 번만 로드

  // 윈도우 리사이즈 시 Swiper 업데이트
  useEffect(() => {
    const handleResize = () => {
      if (swiperRef.current) {
        swiperRef.current.update();
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const loadRecommendKeywords = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const keywordsArray = await getRecommendKeywordsDefault();

      // 추천 검색어 순서를 랜덤으로 섞기 (Fisher-Yates 알고리즘)
      const shuffledKeywords = [...keywordsArray];
      for (let i = shuffledKeywords.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledKeywords[i], shuffledKeywords[j]] = [shuffledKeywords[j], shuffledKeywords[i]];
      }

      setKeywords(shuffledKeywords);
    } catch (err) {
      error('추천 검색어 로딩 오류:', err);
      setError('추천 검색어를 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleKeywordClick = (keyword) => {
    if (onKeywordClick && typeof onKeywordClick === 'function') {
      onKeywordClick(keyword);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span className="ml-2 text-gray-600">추천 검색어를 불러오는 중...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-red-500 mb-4">{error}</p>
        <button
          onClick={loadRecommendKeywords}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          다시 시도
        </button>
      </div>
    );
  }

  if (!keywords || keywords.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">추천 검색어가 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" ref={containerRef}>
      <div className="relative">
        <Swiper
          slidesPerView="auto"
          spaceBetween={8}
          freeMode={true}
          modules={[FreeMode]}
          className="recommend-keywords-swiper"
          allowTouchMove={true}
          grabCursor={true}
          allowSlideNext={true}
          allowSlidePrev={true}
        >
          {keywords.map((keyword, index) => (
            <SwiperSlide key={index} style={{ width: 'auto' }}>
              <div
                onClick={() => handleKeywordClick(keyword)}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white rounded-lg text-sm font-medium transition-colors duration-200 border border-gray-600 hover:border-gray-500 whitespace-nowrap cursor-pointer"
                style={{ minWidth: 'fit-content' }}
                title={keyword}
              >
                {keyword}
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </div>
  );
}
