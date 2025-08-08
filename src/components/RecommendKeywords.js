'use client';

import { useState, useEffect, useRef } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { FreeMode } from 'swiper/modules';
import { getRecommendKeywordsDefault } from '@/lib/recommendKeywords';
import { error } from '@/lib/logger';

// Swiper CSS
import 'swiper/css';
import 'swiper/css/free-mode';

export default function RecommendKeywords({ onKeywordClick }) {
  const [keywords, setKeywords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const containerRef = useRef(null);

  useEffect(() => {
    loadRecommendKeywords();
  }, []); // 빈 의존성 배열로 한 번만 로드

  useEffect(() => {
    loadRecommendKeywords();
  }, []); // 빈 의존성 배열로 한 번만 로드

  const loadRecommendKeywords = async () => {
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
  };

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
      <h3 className="text-lg font-semibold text-gray-800 mb-4">추천 검색어</h3>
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
                className="px-4 py-2 bg-gray-100 hover:bg-blue-100 text-gray-700 hover:text-blue-700 rounded-lg text-sm font-medium transition-colors duration-200 border border-gray-200 hover:border-blue-300 whitespace-nowrap cursor-pointer"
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
