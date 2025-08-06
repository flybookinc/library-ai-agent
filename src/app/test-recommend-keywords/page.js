'use client';

import { useState } from 'react';
import { getRecommendKeywords } from '@/lib/recommendKeywords';

export default function TestRecommendKeywords() {
  const [libCode, setLibCode] = useState('111377');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleTest = async () => {
    try {
      setLoading(true);
      setError(null);
      setResult(null);

      const data = await getRecommendKeywords(libCode);
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="bg-white rounded-lg shadow-lg p-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-8">추천 검색어 API 테스트</h1>

          <div className="space-y-6">
            <div>
              <label htmlFor="libCode" className="block text-sm font-medium text-gray-700 mb-2">
                도서관 코드
              </label>
              <input
                type="text"
                id="libCode"
                value={libCode}
                onChange={(e) => setLibCode(e.target.value)}
                placeholder="111377"
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <button
              onClick={handleTest}
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3 px-6 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-medium transition-colors"
            >
              {loading ? '테스트 중...' : 'API 테스트'}
            </button>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <h3 className="text-lg font-semibold text-red-800 mb-2">오류</h3>
                <p className="text-red-700">{error}</p>
              </div>
            )}

            {result && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h3 className="text-lg font-semibold text-green-800 mb-4">API 응답 결과</h3>
                <div className="bg-white rounded border p-4 overflow-auto max-h-96">
                  <pre className="text-sm text-gray-800 whitespace-pre-wrap">{JSON.stringify(result, null, 2)}</pre>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
