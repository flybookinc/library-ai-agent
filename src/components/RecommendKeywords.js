'use client';

import { useState, useEffect, useCallback } from 'react';
import { getRecommendKeywordsDefault } from '@/lib/recommendKeywords';
import { error } from '@/lib/logger';

export default function RecommendKeywords({ onKeywordClick }) {
  const [keywords, setKeywords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

      // 추천 질문이 많으므로 랜덤 8개만 노출
      setKeywords(shuffledKeywords.slice(0, 8));
    } catch (err) {
      error('추천 검색어 로딩 오류:', err);
      setError('추천 검색어를 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecommendKeywords();
  }, [loadRecommendKeywords]);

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
    <div className="flex flex-wrap gap-2">
      {keywords.map((keyword, index) => (
        <button
          key={`${keyword}-${index}`}
          type="button"
          onClick={() => handleKeywordClick(keyword)}
          className="bg-white border border-gray-200 px-4 py-2 rounded-full text-[15px] text-gray-600 hover:border-[#2157E4] hover:text-[#2157E4] transition-all"
          title={keyword}
        >
          {keyword}
        </button>
      ))}
    </div>
  );
}
