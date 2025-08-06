'use client';

import { useState, useEffect, useRef } from 'react';
import { getRecommendKeywordsDefault } from '@/lib/recommendKeywords';

export default function RecommendKeywords({ onKeywordClick }) {
  const [keywords, setKeywords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const scrollContainerRef = useRef(null);

  useEffect(() => {
    loadRecommendKeywords();
  }, []); // 빈 의존성 배열로 한 번만 로드

  const loadRecommendKeywords = async () => {
    try {
      setLoading(true);
      setError(null);

      const keywordsArray = await getRecommendKeywordsDefault();
      console.log('로드된 추천 검색어:', keywordsArray);

      // 추천 검색어 순서를 랜덤으로 섞기 (Fisher-Yates 알고리즘)
      const shuffledKeywords = [...keywordsArray];
      for (let i = shuffledKeywords.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledKeywords[i], shuffledKeywords[j]] = [shuffledKeywords[j], shuffledKeywords[i]];
      }
      console.log('랜덤 섞인 추천 검색어:', shuffledKeywords);

      setKeywords(shuffledKeywords);
    } catch (err) {
      console.error('추천 검색어 로딩 오류:', err);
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

  // 드래그 스크롤 이벤트 핸들러들
  const handleMouseDown = (e) => {
    setIsDragging(true);
    setStartX(e.pageX - scrollContainerRef.current.offsetLeft);
    setScrollLeft(scrollContainerRef.current.scrollLeft);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    e.preventDefault();
    const x = e.pageX - scrollContainerRef.current.offsetLeft;
    const walk = (x - startX) * 2; // 스크롤 속도 조절
    scrollContainerRef.current.scrollLeft = scrollLeft - walk;
  };

  // 터치 이벤트 핸들러들
  const handleTouchStart = (e) => {
    setIsDragging(true);
    setStartX(e.touches[0].pageX - scrollContainerRef.current.offsetLeft);
    setScrollLeft(scrollContainerRef.current.scrollLeft);
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  const handleTouchMove = (e) => {
    if (!isDragging) return;
    e.preventDefault();
    const x = e.touches[0].pageX - scrollContainerRef.current.offsetLeft;
    const walk = (x - startX) * 2; // 스크롤 속도 조절
    scrollContainerRef.current.scrollLeft = scrollLeft - walk;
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
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-800 mb-4">추천 검색어</h3>
      <div className="relative">
        <div
          ref={scrollContainerRef}
          className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide cursor-grab active:cursor-grabbing select-none"
          onMouseDown={handleMouseDown}
          onMouseLeave={handleMouseLeave}
          onMouseUp={handleMouseUp}
          onMouseMove={handleMouseMove}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchMove={handleTouchMove}
        >
          {keywords.map((keyword, index) => (
            <button
              key={index}
              onClick={() => handleKeywordClick(keyword)}
              className="px-4 py-2 bg-gray-100 hover:bg-blue-100 text-gray-700 hover:text-blue-700 rounded-lg text-sm font-medium transition-colors duration-200 border border-gray-200 hover:border-blue-300 whitespace-nowrap flex-shrink-0 min-w-max"
              title={keyword}
            >
              {keyword}
            </button>
          ))}
        </div>
        {/* 스크롤 그라데이션 효과 */}
        <div className="absolute top-0 right-0 w-8 h-full bg-gradient-to-l from-blue-50 to-transparent pointer-events-none"></div>
        <div className="absolute top-0 left-0 w-8 h-full bg-gradient-to-r from-blue-50 to-transparent pointer-events-none"></div>
      </div>
    </div>
  );
}
