'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';

export default function Home() {
  const [prompt, setPrompt] = useState('');
  const [selectedModel, setSelectedModel] = useState('gemini-2.5-pro');
  const [recommendations, setRecommendations] = useState('');
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [streamingBooks, setStreamingBooks] = useState([]);
  const [history, setHistory] = useState([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [responseTime, setResponseTime] = useState(null);
  const [expandedDescriptions, setExpandedDescriptions] = useState({});

  // AI 모델 옵션
  const modelOptions = [
    {
      value: 'gemini-2.5-pro',
      label: 'Gemini 2.5 Pro',
      description: '가장 정확하고 상세한 추천 (기본값)',
      speed: '보통',
      accuracy: '매우 높음',
    },
    {
      value: 'gemini-2.5-flash',
      label: 'Gemini 2.5 Flash',
      description: '빠른 응답과 좋은 품질의 균형',
      speed: '빠름',
      accuracy: '높음',
    },
    {
      value: 'gemini-1.5-flash',
      label: 'Gemini 1.5 Flash',
      description: '가장 빠른 응답 속도',
      speed: '매우 빠름',
      accuracy: '보통',
    },
  ];

  // 로컬 스토리지에서 히스토리 불러오기
  useEffect(() => {
    const savedHistory = localStorage.getItem('bookRecommendationHistory');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (error) {
        console.error('히스토리 로드 오류:', error);
      }
    }
    setHistoryLoading(false);
  }, []);

  // 히스토리가 변경될 때마다 로컬 스토리지에 저장
  useEffect(() => {
    localStorage.setItem('bookRecommendationHistory', JSON.stringify(history));
  }, [history]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setLoading(true);
    setBooks([]);
    setStreamingBooks([]);
    setStatus('');
    setRecommendations('');
    setResponseTime(null);

    try {
      // 히스토리에서 모든 책 제목 수집
      const excludedBooks = history.flatMap((item) => item.books.map((book) => book.title));

      console.log('제외할 책들:', excludedBooks);

      if (excludedBooks.length > 0) {
        setStatus(`이미 추천된 ${excludedBooks.length}권의 책을 제외하고 새로운 책을 추천합니다...`);
      }

      const response = await fetch('/api/recommend', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt,
          model: selectedModel,
          excludedBooks: excludedBooks,
        }),
      });

      if (!response.ok) {
        throw new Error('API 요청에 실패했습니다.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              switch (data.type) {
                case 'status':
                  setStatus(data.data);
                  break;
                case 'recommendations':
                  setRecommendations(data.data);
                  break;
                case 'recommendations_stream':
                  setRecommendations((prev) => prev + data.data);
                  break;
                case 'response_time':
                  setResponseTime(data.data);
                  break;
                case 'book':
                  console.log('Received book data:', data.data);
                  console.log('detailLink:', data.data.detailLink);
                  setStreamingBooks((prev) => [...prev, data.data]);
                  break;
                case 'complete':
                  console.log('Complete books data:', data.data.books);
                  data.data.books.forEach((book, index) => {
                    console.log(`Book ${index + 1} detailLink:`, book.detailLink);
                  });
                  setBooks(data.data.books);
                  setLoading(false);

                  // API에서 받은 responseTime 사용
                  const finalResponseTime = data.data.responseTime || responseTime;
                  setResponseTime(finalResponseTime);

                  // 히스토리에 추가
                  const historyItem = {
                    id: Date.now(),
                    prompt: prompt,
                    model: selectedModel,
                    books: data.data.books,
                    timestamp: new Date().toLocaleString('ko-KR'),
                    responseTime: finalResponseTime,
                  };
                  setHistory((prev) => [historyItem, ...prev.slice(0, 9)]); // 최대 10개만 유지
                  break;
                case 'error':
                  console.error('=== Frontend Error Details ===');
                  console.error('Error message:', data.data);
                  console.error('Error type:', data.errorType);
                  console.error('Error details:', data.errorDetails);
                  console.error('=== End Frontend Error Details ===');

                  setStatus(data.data);
                  setLoading(false);
                  break;
              }
            } catch (error) {
              console.error('JSON 파싱 오류:', error);
            }
          }
        }
      }
    } catch (error) {
      console.error('Error:', error);
      setStatus('추천을 가져오는 중 오류가 발생했습니다.');
      setLoading(false);
    }
  };

  // 히스토리 아이템 클릭 핸들러
  const handleHistoryClick = (historyItem) => {
    setPrompt(historyItem.prompt);
    setSelectedModel(historyItem.model || 'gemini-2.5-pro');
    setBooks(historyItem.books);
    setStreamingBooks([]);
    setRecommendations('');
    setStatus('');
    setLoading(false);
    setShowHistoryModal(false); // 모바일에서 모달 닫기
  };

  // 히스토리 아이템 삭제 핸들러
  const handleDeleteHistory = (e, historyId) => {
    e.stopPropagation(); // 클릭 이벤트 전파 방지
    setHistory((prev) => prev.filter((item) => item.id !== historyId));
  };

  // 전체 히스토리 삭제 핸들러
  const handleClearAllHistory = () => {
    if (window.confirm('모든 추천 히스토리를 삭제하시겠습니까?')) {
      setHistory([]);
    }
  };

  // 설명 더보기/접기 토글 함수
  const toggleDescription = (bookIndex) => {
    setExpandedDescriptions((prev) => ({
      ...prev,
      [bookIndex]: !prev[bookIndex],
    }));
  };

  // 현재 표시할 책 목록 (스트리밍 중이면 streamingBooks, 완료되면 books)
  const displayBooks = loading ? streamingBooks : books;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="container mx-auto px-4 py-6">
          <div className="flex justify-center items-center">
            <svg
              width="307"
              height="33"
              viewBox="0 0 307 33"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="h-8 w-auto"
            >
              <path
                d="M17.6436 12.2016L19.3713 7.45765H33.5374L36.2388 0.0366211H11.6257L0 31.9756H10.447L15.091 19.2151H29.2351L31.7901 12.2016H17.6436Z"
                fill="#2157E4"
              ></path>
              <path
                d="M132.985 16.0281C132.985 10.9864 134.391 7.05988 137.2 4.25106C140.009 1.44225 143.921 0.0366211 148.935 0.0366211C153.95 0.0366211 158.038 1.41541 160.817 4.17542C163.599 6.93542 164.988 10.8009 164.988 15.7743C164.988 19.3835 164.38 22.3436 163.165 24.6546C161.95 26.9656 160.193 28.7641 157.899 30.0478C155.602 31.3338 152.74 31.9756 149.314 31.9756C145.887 31.9756 142.947 31.4217 140.665 30.3113C138.383 29.201 136.531 27.4464 135.113 25.0451C133.696 22.6438 132.985 19.6373 132.985 16.0281ZM142.53 16.0696C142.53 19.1883 143.11 21.4285 144.267 22.7902C145.426 24.1519 147.003 24.8328 148.996 24.8328C150.99 24.8328 152.635 24.1666 153.758 22.8317C154.88 21.4969 155.444 19.1029 155.444 15.6474C155.444 12.741 154.858 10.6154 153.684 9.27326C152.511 7.93108 150.919 7.26243 148.911 7.26243C146.903 7.26243 145.441 7.94328 144.277 9.30498C143.11 10.6667 142.527 12.9215 142.527 16.0671L142.53 16.0696Z"
                fill="#2157E4"
              ></path>
              <path
                d="M168.927 16.0281C168.927 10.9864 170.332 7.05988 173.141 4.25106C175.95 1.44225 179.862 0.0366211 184.877 0.0366211C189.891 0.0366211 193.979 1.41541 196.759 4.17542C199.54 6.93542 200.929 10.8009 200.929 15.7743C200.929 19.3835 200.321 22.3436 199.106 24.6546C197.891 26.9656 196.134 28.7641 193.84 30.0478C191.544 31.3338 188.681 31.9756 185.255 31.9756C181.829 31.9756 178.888 31.4217 176.606 30.3113C174.325 29.201 172.472 27.4464 171.055 25.0451C169.637 22.6438 168.927 19.6373 168.927 16.0281ZM178.471 16.0696C178.471 19.1883 179.051 21.4285 180.208 22.7902C181.367 24.1519 182.944 24.8328 184.938 24.8328C186.931 24.8328 188.576 24.1666 189.699 22.8317C190.821 21.4969 191.385 19.1029 191.385 15.6474C191.385 12.741 190.799 10.6154 189.625 9.27326C188.452 7.93108 186.861 7.26243 184.852 7.26243C182.844 7.26243 181.382 7.94328 180.218 9.30498C179.051 10.6667 178.468 12.9215 178.468 16.0671L178.471 16.0696Z"
                fill="#2157E4"
              ></path>
              <path
                d="M205.786 0.0366211H215.654V12.1065L225.991 0.0366211H239.118L227.463 12.0918L239.64 31.9756H227.487L220.752 18.8393L215.654 24.1812V31.9756H205.786V0.0366211Z"
                fill="#2157E4"
              ></path>
              <path
                d="M100.519 0.0366211H118.995C122.075 0.0366211 124.439 0.798003 126.087 2.32321C127.734 3.84841 128.559 5.73722 128.559 7.9872C128.559 9.87602 127.971 11.494 126.794 12.8459C126.011 13.7464 124.864 14.4589 123.351 14.9812C125.645 15.5327 127.334 16.482 128.417 17.8242C129.498 19.1688 130.04 20.855 130.04 22.8903C130.04 24.5473 129.654 26.0359 128.886 27.3561C128.117 28.6787 127.063 29.7232 125.728 30.4943C124.901 30.9726 123.651 31.3216 121.98 31.5412C119.756 31.8316 118.282 31.9781 117.558 31.9781H100.519V0.0366211ZM110.476 12.5653H114.768C116.308 12.5653 117.38 12.2993 117.982 11.7697C118.585 11.2402 118.888 10.4739 118.888 9.47092C118.888 8.54116 118.588 7.81394 117.982 7.29171C117.38 6.76948 116.33 6.50837 114.834 6.50837H110.478V12.5653H110.476ZM110.476 25.1159H115.508C117.206 25.1159 118.404 24.8157 119.102 24.2105C119.8 23.6077 120.149 22.7975 120.149 21.7824C120.149 20.838 119.805 20.079 119.115 19.5055C118.424 18.9321 117.216 18.6441 115.486 18.6441H110.476V25.1159Z"
                fill="#2157E4"
              ></path>
              <path
                d="M46.3955 23.5784L54.9635 0.0366211H44.5604L32.9347 31.9756H58.4019L61.4572 23.5784H46.3955Z"
                fill="#2157E4"
              ></path>
              <path
                d="M61.3253 0.106934H72.2385L78.6443 10.8346L85.0648 0.106934H95.9194L83.5567 18.5875V31.9044H73.71V18.5875L61.3253 0.106934Z"
                fill="#2157E4"
              ></path>
              <path
                d="M277.248 26.7167H266.022L264.463 32H254.367L266.393 0H277.18L289.205 32H278.851L277.25 26.7167H277.248ZM275.196 19.7984L271.664 8.29467L268.17 19.7984H275.198H275.196Z"
                fill="#2157E4"
              ></path>
              <path
                d="M306.832 6.91588V0H304.541H294.63H292.339V6.91588H294.63V25.0866H292.339V32H294.63H304.541H306.832V25.0866H304.541V6.91588H306.832Z"
                fill="#2157E4"
              ></path>
            </svg>
          </div>
          <p className="text-center text-lg text-gray-600 mt-2">당신에게 딱 맞는 📚을 추천해드립니다</p>
        </div>
      </header>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-8">
        {/* 모바일 히스토리 버튼 */}
        <div className="lg:hidden mb-6 flex justify-end">
          <button
            onClick={() => setShowHistoryModal(true)}
            className="border border-gray-300 text-gray-700 bg-white py-2 px-4 rounded-lg hover:bg-gray-100 transition-colors flex items-center justify-center space-x-2 font-medium"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>추천 히스토리 보기</span>
          </button>
        </div>

        <div className="flex gap-8">
          {/* 히스토리 사이드바 - 데스크톱에서만 표시 */}
          <div className="hidden lg:block w-80 flex-shrink-0">
            <div className="bg-white rounded-lg shadow-lg p-6 sticky top-8">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-gray-800">추천 히스토리</h3>
                {!historyLoading && history.length > 0 && (
                  <button
                    onClick={handleClearAllHistory}
                    className="text-xs text-red-600 hover:text-red-800 transition-colors font-medium"
                  >
                    전체 삭제
                  </button>
                )}
              </div>
              {historyLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                  <span className="ml-2 text-sm text-gray-500">히스토리 불러오는 중...</span>
                </div>
              ) : history.length === 0 ? (
                <p className="text-gray-500 text-sm">아직 추천 히스토리가 없습니다.</p>
              ) : (
                <div className="space-y-3">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleHistoryClick(item)}
                      className="p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors border border-gray-200 relative group"
                    >
                      <button
                        onClick={(e) => handleDeleteHistory(e, item.id)}
                        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                        title="삭제"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                      <p className="text-sm font-medium text-gray-900 line-clamp-2 mb-1 pr-6">{item.prompt}</p>
                      <p className="text-xs text-gray-500 mb-2">
                        {item.books.length}권의 책 • {item.timestamp}
                        {item.responseTime && (
                          <span className="ml-2 text-blue-600">• AI 응답: {item.responseTime}ms</span>
                        )}
                        {item.model && (
                          <span className="ml-2 text-purple-600">
                            • {modelOptions.find((m) => m.value === item.model)?.label || item.model}
                          </span>
                        )}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {item.books.slice(0, 3).map((book, index) => (
                          <span
                            key={index}
                            className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded truncate max-w-20"
                          >
                            {book.title}
                          </span>
                        ))}
                        {item.books.length > 3 && (
                          <span className="text-xs text-gray-500">+{item.books.length - 3}권 더</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 메인 콘텐츠 */}
          <div className="flex-1 max-w-4xl">
            <div className="bg-white rounded-lg shadow-lg p-8 mb-8">
              <h2 className="text-2xl font-bold text-gray-800 mb-6">도서 추천받기</h2>
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* AI 모델 선택 */}
                <div>
                  <label className="block text-base font-semibold text-gray-800 mb-3">AI 모델 선택</label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {modelOptions.map((option) => (
                      <div
                        key={option.value}
                        className={`relative border-2 rounded-lg p-4 cursor-pointer transition-all duration-200 ${
                          selectedModel === option.value
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                        onClick={() => setSelectedModel(option.value)}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex items-center space-x-2">
                            <input
                              type="radio"
                              name="model"
                              value={option.value}
                              checked={selectedModel === option.value}
                              onChange={() => setSelectedModel(option.value)}
                              className="text-blue-600 focus:ring-blue-500"
                            />
                            <span className="font-medium text-gray-900">{option.label}</span>
                          </div>
                          {selectedModel === option.value && (
                            <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                              <path
                                fillRule="evenodd"
                                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                                clipRule="evenodd"
                              />
                            </svg>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 mb-2">{option.description}</p>
                        <div className="flex items-center justify-between text-xs text-gray-500">
                          <span>속도: {option.speed}</span>
                          <span>정확도: {option.accuracy}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="prompt" className="block text-base font-semibold text-gray-800 mb-3">
                    어떤 책을 찾고 계신가요?
                  </label>
                  <textarea
                    id="prompt"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="예: 자기계발서 중에서 시간관리에 관한 책을 추천해주세요"
                    className="w-full p-6 border-2 border-gray-200 rounded-xl focus:ring-4 focus:ring-blue-100 focus:border-blue-500 focus:outline-none resize-none text-lg leading-relaxed font-medium placeholder-gray-400 text-gray-900 shadow-sm transition-all duration-200 hover:border-gray-300"
                    rows={4}
                    disabled={loading}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !prompt.trim()}
                  className="w-full bg-blue-600 text-white py-3 px-6 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-medium transition-colors"
                >
                  {loading ? '추천 도서를 찾는 중...' : '도서 추천받기'}
                </button>
              </form>
            </div>

            {/* 진행 상황 표시 */}
            {loading && status && !status.includes('오류') && !status.includes('문제') && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-8">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
                    <p className="text-blue-800 font-medium">{status}</p>
                  </div>
                  {responseTime && (
                    <div className="text-sm text-blue-600 bg-blue-100 px-3 py-1 rounded-full">
                      응답 시작: {responseTime}ms
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 오류 메시지 표시 */}
            {status &&
              (status.includes('오류') ||
                status.includes('문제') ||
                status.includes('과부하') ||
                status.includes('실패')) && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-8">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="flex-shrink-0">
                        <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                      <p className="text-red-800 font-medium">{status}</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        handleSubmit(e);
                      }}
                      className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                    >
                      다시 시도
                    </button>
                  </div>
                </div>
              )}

            {/* 추천 도서 목록 */}
            {displayBooks.length > 0 && (
              <div className="bg-white rounded-lg shadow-lg p-8">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold text-gray-800">
                    추천 도서 {loading && <span className="text-sm text-gray-500">(검색 중...)</span>}
                  </h2>
                  {responseTime && !loading && (
                    <div className="text-sm text-gray-600 bg-gray-100 px-3 py-1 rounded-full">
                      AI 응답 시작: {responseTime}ms
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {displayBooks.map((book, index) => (
                    <div key={index} className="bg-gray-50 rounded-lg p-4 hover:shadow-md transition-shadow">
                      <div className="flex items-start space-x-4">
                        {book.cover ? (
                          <div className="flex-shrink-0">
                            <Image
                              src={book.cover}
                              alt={book.title}
                              width={80}
                              height={120}
                              className="rounded-md shadow-sm"
                            />
                          </div>
                        ) : (
                          <div className="flex-shrink-0 w-20 h-30 bg-gray-200 rounded-md flex items-center justify-center">
                            <span className="text-gray-400 text-xs">이미지 없음</span>
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">{book.title}</h3>
                            {book.detailLink && (
                              <a
                                href={book.detailLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-shrink-0 p-1 hover:bg-gray-100 rounded transition-colors"
                                title="책 상세 보기"
                              >
                                <svg
                                  className="w-4 h-4 text-blue-600"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                  />
                                </svg>
                              </a>
                            )}
                          </div>
                          <p className="text-sm text-gray-600 mb-2">{book.author}</p>
                          <p className="text-xs text-gray-500 mb-1">{book.publisher}</p>
                          <p className="text-xs text-gray-500 mb-1">{book.pubDate}</p>
                          {book.page && <p className="text-xs text-gray-500 mb-1">{book.page}쪽</p>}
                          {book.isbn13 && <p className="text-xs text-gray-500 mb-1">{book.isbn13}</p>}
                          {book.price && (
                            <p className="text-sm font-medium text-blue-600">{book.price.toLocaleString()}원</p>
                          )}
                        </div>
                      </div>
                      {book.description && (
                        <div className="mt-3">
                          <p className={`text-sm text-gray-700 ${expandedDescriptions[index] ? '' : 'line-clamp-3'}`}>
                            {book.description}
                          </p>
                          {book.description.length > 100 && (
                            <button
                              onClick={() => toggleDescription(index)}
                              className="mt-2 text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors"
                            >
                              {expandedDescriptions[index] ? '접기' : '더보기'}
                            </button>
                          )}
                        </div>
                      )}
                      {book.recommendationReason && (
                        <div className="mt-3 pt-3 border-t border-gray-200">
                          <h4 className="text-sm font-semibold text-blue-600 mb-1">추천 이유</h4>
                          <p className="text-sm text-gray-700 leading-relaxed">{book.recommendationReason}</p>
                        </div>
                      )}

                      {book.summaryLink && (
                        <div className="mt-3 pt-3 border-t border-gray-200">
                          <a
                            href={book.summaryLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center text-sm font-medium text-green-600 hover:text-green-700 transition-colors"
                          >
                            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                              />
                            </svg>
                            책 요약 보기
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 텍스트 형태의 추천 결과 */}
            {recommendations && displayBooks.length === 0 && (
              <div className="bg-white rounded-lg shadow-lg p-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-6">추천 도서</h2>
                <div className="prose max-w-none">
                  <div className="whitespace-pre-wrap text-gray-700 leading-relaxed">{recommendations}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 히스토리 모달 - 모바일에서만 표시 */}
      {showHistoryModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md max-h-[80vh] overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b">
              <h3 className="text-lg font-bold text-gray-800">추천 히스토리</h3>
              <div className="flex items-center space-x-3">
                {!historyLoading && history.length > 0 && (
                  <button
                    onClick={handleClearAllHistory}
                    className="text-sm text-red-600 hover:text-red-800 transition-colors font-medium"
                  >
                    전체 삭제
                  </button>
                )}
                <button
                  onClick={() => setShowHistoryModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
              {historyLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                  <span className="ml-2 text-sm text-gray-500">히스토리 불러오는 중...</span>
                </div>
              ) : history.length === 0 ? (
                <p className="text-gray-500 text-sm">아직 추천 히스토리가 없습니다.</p>
              ) : (
                <div className="space-y-3">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleHistoryClick(item)}
                      className="p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors border border-gray-200 relative group"
                    >
                      <button
                        onClick={(e) => handleDeleteHistory(e, item.id)}
                        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                        title="삭제"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                      <p className="text-sm font-medium text-gray-900 line-clamp-2 mb-1 pr-6">{item.prompt}</p>
                      <p className="text-xs text-gray-500 mb-2">
                        {item.books.length}권의 책 • {item.timestamp}
                        {item.responseTime && (
                          <span className="ml-2 text-blue-600">• AI 응답: {item.responseTime}ms</span>
                        )}
                        {item.model && (
                          <span className="ml-2 text-purple-600">
                            • {modelOptions.find((m) => m.value === item.model)?.label || item.model}
                          </span>
                        )}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {item.books.slice(0, 3).map((book, index) => (
                          <span
                            key={index}
                            className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded truncate max-w-20"
                          >
                            {book.title}
                          </span>
                        ))}
                        {item.books.length > 3 && (
                          <span className="text-xs text-gray-500">+{item.books.length - 3}권 더</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
