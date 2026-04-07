"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import TypingAnimation from "../components/TypingAnimation";
import RecommendKeywords from "../components/RecommendKeywords";
import Logo from "../components/Logo";
import { log, error } from "../lib/logger";
import { saveAIRecommendationComplete } from "../lib/recommendationUtils";
import {
  likeBookRecommendation,
  dislikeBookRecommendation,
  cancelBookReaction,
} from "../services/bookReactionService";

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [streamingBooks, setStreamingBooks] = useState([]);
  const [history, setHistory] = useState([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [expandedDescriptions, setExpandedDescriptions] = useState({});
  const [recommendMent, setRecommendMent] = useState("");
  const [mentLoading, setMentLoading] = useState(false);
  const [mentKey, setMentKey] = useState(0);
  const [showProgressAfterMent, setShowProgressAfterMent] = useState(false);
  const [bookReactions, setBookReactions] = useState({}); // 도서별 좋아요/싫어요 상태
  const [currentRecommendationId, setCurrentRecommendationId] = useState(null); // 현재 추천 결과 ID
  const [inputFocused, setInputFocused] = useState(false); // input 포커스 상태
  const [showHistorySidebar, setShowHistorySidebar] = useState(false); // 히스토리 사이드바 표시 상태 (기본값: 숨김)
  const [ssoActive, setSsoActive] = useState(false); // POST / 로 저장된 Bookers SSO 컨텍스트

  useEffect(() => {
    let cancelled = false;
    fetch("/api/sso/status")
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data?.active) setSsoActive(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // 화면 크기에 따른 히스토리 사이드바 자동 조절
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        // lg 브레이크포인트 (1024px) 미만일 때
        setShowHistorySidebar(false);
      }
    };

    // 초기 로드 시 실행
    handleResize();

    // 리사이즈 이벤트 리스너 추가
    window.addEventListener("resize", handleResize);

    // 클린업 함수
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  const resultsRef = useRef(null);
  const booksCompletedRef = useRef(false); // 책 추천 완료 상태 추적
  const currentMentRef = useRef(""); // 현재 추천맨트 값 추적
  const recommendationsRef = useRef(""); // recommendations 데이터 ref 저장

  // 로컬 스토리지에서 히스토리 불러오기
  useEffect(() => {
    const savedHistory = localStorage.getItem("bookRecommendationHistory");
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (error) {
        error("히스토리 로드 오류:", error);
      }
    }
    setHistoryLoading(false);
  }, []);

  // 히스토리가 변경될 때마다 로컬 스토리지에 저장
  useEffect(() => {
    localStorage.setItem("bookRecommendationHistory", JSON.stringify(history));
  }, [history]);

  // 히스토리에 추가하는 함수
  const addToHistory = (booksData = null) => {
    const booksToUse = booksData || books;
    log("addToHistory", prompt.trim(), booksToUse.length);
    log("recommendMent", currentMentRef.current);

    if (!prompt.trim() || booksToUse.length === 0) return;

    const historyItem = {
      id: Date.now(),
      prompt: prompt,
      books: booksToUse,
      ment: currentMentRef.current,
      timestamp: new Date().toLocaleString("ko-KR"),
      recommendationId: currentRecommendationId, // 추천 결과 ID 저장
      bookReactions: bookReactions, // 도서 반응 상태 저장
    };
    setHistory((prev) => [historyItem, ...prev.slice(0, 9)]); // 최대 10개만 유지
  };

  // 백엔드 서버에 추천결과 저장하는 함수
  const saveRecommendationToServer = async (booksData = null) => {
    const booksToUse = booksData || books;

    if (!prompt.trim() || booksToUse.length === 0) return;

    try {
      // ref에서 recommendations 데이터 가져오기 (상태보다 안정적)
      let recommendationsData = recommendationsRef.current || recommendations;

      // recommendations 데이터가 없으면 잠시 대기 (최대 3초)
      if (!recommendationsData) {
        log("recommendations 데이터가 없어 대기 중...");
        for (let i = 0; i < 30; i++) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          recommendationsData = recommendationsRef.current || recommendations;
          if (recommendationsData) {
            log("recommendations 데이터 확인됨");
            break;
          }
        }
      }

      // 여전히 데이터가 없으면 빈 문자열로 처리
      if (!recommendationsData) {
        log("recommendations 데이터를 찾을 수 없어 빈 문자열로 처리");
        recommendationsData = "";
      }

      log("API 호출 데이터:", {
        prompt: prompt.trim(),
        booksCount: booksToUse.length,
        recommendationsLength: recommendationsData.length,
        ment: currentMentRef.current,
      });

      const result = await saveAIRecommendationComplete(
        prompt.trim(),
        booksToUse,
        recommendationsData,
        currentMentRef.current
      );

      /*
       result {
        id: recommendation.id,
        bookCount: books.length,
        books: {
          id,
          bookRecommendationBookId,
        },
    }
      */

      if (result.success) {
        log("추천결과 백엔드 저장 성공");
        // 추천 결과 ID 저장
        if (result.data && result.data.id) {
          setCurrentRecommendationId(result.data.id);
          log("추천 결과 ID 저장:", result.data.id);
          log("result.data.books", result.data.books);

          // bookRecommendationBookId를 books 데이터에 설정
          if (result.data.books && Array.isArray(result.data.books)) {
            const updatedBooks = booksToUse.map((book, index) => {
              const backendBook = result.data.books.find(
                (b) => b.refBookId === book.id
              );
              log("backendBook", backendBook);
              return {
                ...book,
                bookRecommendationBookId:
                  backendBook?.bookRecommendationBookId || null,
              };
            });

            // books 상태 업데이트
            setBooks(updatedBooks);

            // streamingBooks도 함께 업데이트 (스트리밍 중인 경우)
            if (loading) {
              setStreamingBooks(updatedBooks);
            }

            log(
              "bookRecommendationBookId 설정 완료:",
              updatedBooks.map((b) => ({
                id: b.id,
                bookRecommendationBookId: b.bookRecommendationBookId,
              }))
            );
          }
        }
      } else {
        error("추천결과 백엔드 저장 실패:", result.error);
      }
    } catch (saveError) {
      error("추천결과 백엔드 저장 중 오류:", saveError);
    }
  };

  const handleKeywordClick = (keyword) => {
    if (typeof window !== "undefined" && window.gtag) {
      window.gtag("event", "recommendation_keyword_click", {
        event_category: "engagement",
        event_label: "추천 키워드 클릭",
        value: 1,
        custom_parameter: keyword,
      });
    }
    setPrompt(keyword);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    // GA 이벤트 트리거
    if (typeof window !== "undefined" && window.gtag) {
      window.gtag("event", "book_recommendation_request", {
        event_category: "engagement",
        event_label: "도서 추천받기",
        value: 1,
        custom_parameter: prompt.trim(),
      });
    }

    // 동시에 API 호출 시작
    setLoading(true);
    setMentLoading(true);
    setBooks([]);
    setStreamingBooks([]);
    setStatus("");
    setRecommendations("");
    setRecommendMent("");
    setShowProgressAfterMent(false);
    setCurrentRecommendationId(null); // 추천 결과 ID 초기화
    setBookReactions({}); // 도서 반응 상태 초기화
    booksCompletedRef.current = false; // 책 추천 완료 플래그 초기화
    currentMentRef.current = ""; // 추천맨트 ref 초기화
    recommendationsRef.current = ""; // recommendations ref 초기화

    // 부드러운 스크롤로 결과 영역으로 이동
    setTimeout(() => {
      if (resultsRef.current) {
        resultsRef.current.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    }, 200);

    try {
      // 추천맨트와 책 추천 API를 병렬로 호출
      const [mentResponse, bookResponse] = await Promise.all([
        fetch("/api/recommend-ment", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prompt }),
        }),
        fetch("/api/recommend", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prompt }),
        }),
      ]);

      // 추천맨트 스트림 처리
      if (mentResponse.ok) {
        const mentReader = mentResponse.body.getReader();
        const mentDecoder = new TextDecoder();

        const processMentStream = async () => {
          while (true) {
            const { done, value } = await mentReader.read();
            if (done) break;

            const chunk = mentDecoder.decode(value);
            const lines = chunk.split("\n");

            for (const line of lines) {
              if (line.startsWith("data: ")) {
                try {
                  const data = JSON.parse(line.slice(6));

                  switch (data.type) {
                    case "ment":
                      setRecommendMent(data.data);
                      currentMentRef.current = data.data; // 현재 추천맨트 값 저장
                      setMentKey((prev) => prev + 1);
                      break;
                    case "complete":
                      setMentLoading(false);
                      // 추천맨트가 완료되어도 비디오는 계속 재생 (책 추천이 완료될 때까지)
                      break;
                    case "error":
                      setStatus(data.data);
                      setMentLoading(false);

                      // GA 이벤트 트리거 - 추천맨트 오류
                      if (typeof window !== "undefined" && window.gtag) {
                        window.gtag("event", "recommend_ment_error", {
                          event_category: "error",
                          event_label: "추천맨트 오류",
                          value: 1,
                          custom_parameter: prompt.trim(),
                          error_message: data.data,
                        });
                      }
                      break;
                  }
                } catch (error) {
                  error("JSON 파싱 오류:", error);
                }
              }
            }
          }
        };

        // 백그라운드에서 추천맨트 스트림 처리
        processMentStream();
      }

      // 책 추천 스트림 처리
      if (!bookResponse.ok) {
        throw new Error("API 요청에 실패했습니다.");
      }

      const reader = bookResponse.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              switch (data.type) {
                case "status":
                  setStatus(data.data);
                  break;
                case "recommendations":
                  log("setRecommendations++");

                  setRecommendations(data.data);
                  recommendationsRef.current = data.data; // ref에도 저장
                  break;
                case "book":
                  log("Received book data:", data.data);
                  log("detailLink:", data.data.detailLink);
                  setStreamingBooks((prev) => [...prev, data.data]);
                  break;
                case "complete":
                  log("Complete books data:", data.data.books);
                  data.data.books.forEach((book, index) => {
                    log(`Book ${index + 1} detailLink:`, book.detailLink);
                  });
                  setBooks(data.data.books);
                  setLoading(false);
                  booksCompletedRef.current = true; // 책 추천 완료 표시

                  // GA 이벤트 트리거 - 추천 완료
                  if (typeof window !== "undefined" && window.gtag) {
                    window.gtag("event", "book_recommendation_complete", {
                      event_category: "engagement",
                      event_label: "도서 추천 완료",
                      value: data.data.books.length,
                      custom_parameter: prompt.trim(),
                    });
                  }

                  // recommendations 데이터가 ref에 저장되어 있는지 확인
                  if (!recommendationsRef.current && recommendations) {
                    recommendationsRef.current = recommendations;
                    log("complete 시점에서 recommendations ref 업데이트");
                  }

                  // 추천도서 결과가 complete된 시점에 히스토리에 저장
                  addToHistory(data.data.books);

                  // 백엔드 서버에 추천결과 저장
                  saveRecommendationToServer(data.data.books);
                  break;
                case "error":
                  setStatus(data.data);
                  setLoading(false);

                  // GA 이벤트 트리거 - 오류 발생
                  if (typeof window !== "undefined" && window.gtag) {
                    window.gtag("event", "book_recommendation_error", {
                      event_category: "error",
                      event_label: "도서 추천 오류",
                      value: 1,
                      custom_parameter: prompt.trim(),
                      error_message: data.data,
                    });
                  }
                  break;
              }
            } catch (error) {
              error("JSON 파싱 오류:", error);
            }
          }
        }
      }
    } catch (error) {
      error("Error:", error);
      setStatus("추천을 가져오는 중 오류가 발생했습니다.");
      setLoading(false);
      setMentLoading(false);

      // GA 이벤트 트리거 - 네트워크 오류 등
      if (typeof window !== "undefined" && window.gtag) {
        window.gtag("event", "book_recommendation_network_error", {
          event_category: "error",
          event_label: "도서 추천 네트워크 오류",
          value: 1,
          custom_parameter: prompt.trim(),
          error_message: error.message,
        });
      }
    }
  };

  // 히스토리 아이템 클릭 핸들러
  const handleHistoryClick = (historyItem) => {
    // GA 이벤트 트리거 - 히스토리 클릭
    if (typeof window !== "undefined" && window.gtag) {
      window.gtag("event", "history_item_click", {
        event_category: "engagement",
        event_label: "히스토리 아이템 클릭",
        value: 1,
        custom_parameter: historyItem.prompt,
      });
    }

    setPrompt(historyItem.prompt);
    setBooks(historyItem.books);
    setStreamingBooks([]);
    setRecommendations("");
    setStatus("");
    setLoading(false);
    setRecommendMent(historyItem.ment || "");
    setMentLoading(false);
    setMentKey((prev) => prev + 1); // 타이핑 애니메이션 재시작
    setShowProgressAfterMent(false);
    setShowHistoryModal(false); // 모바일에서 모달 닫기

    // 히스토리 아이템의 추천 결과 ID 설정 (있는 경우)
    if (historyItem.recommendationId) {
      setCurrentRecommendationId(historyItem.recommendationId);
      log("히스토리에서 추천 결과 ID 설정:", historyItem.recommendationId);
    } else {
      setCurrentRecommendationId(null);
    }

    // 히스토리 아이템의 도서 반응 상태 복원 (있는 경우)
    if (historyItem.bookReactions) {
      setBookReactions(historyItem.bookReactions);
    } else {
      setBookReactions({});
    }
  };

  // 히스토리 아이템 삭제 핸들러
  const handleDeleteHistory = (e, historyId) => {
    e.stopPropagation(); // 클릭 이벤트 전파 방지

    // GA 이벤트 트리거 - 히스토리 삭제
    if (typeof window !== "undefined" && window.gtag) {
      const historyItem = history.find((item) => item.id === historyId);
      if (historyItem) {
        window.gtag("event", "history_item_delete", {
          event_category: "engagement",
          event_label: "히스토리 아이템 삭제",
          value: 1,
          custom_parameter: historyItem.prompt,
        });
      }
    }

    setHistory((prev) => prev.filter((item) => item.id !== historyId));
  };

  // 전체 히스토리 삭제 핸들러
  const handleClearAllHistory = () => {
    if (window.confirm("모든 추천 히스토리를 삭제하시겠습니까?")) {
      // GA 이벤트 트리거 - 전체 히스토리 삭제
      if (typeof window !== "undefined" && window.gtag) {
        window.gtag("event", "history_clear_all", {
          event_category: "engagement",
          event_label: "전체 히스토리 삭제",
          value: history.length,
        });
      }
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

  // 좋아요/싫어요 핸들러
  const handleBookReaction = async (bookIndex, bookTitle, reaction) => {
    const currentReaction = bookReactions[bookIndex];
    const isCanceling = currentReaction === reaction; // 같은 반응을 다시 누르면 취소

    // GA 이벤트 트리거
    if (typeof window !== "undefined" && window.gtag) {
      window.gtag("event", "book_reaction", {
        event_category: "engagement",
        event_label: isCanceling
          ? reaction === "like"
            ? "도서 좋아요 취소"
            : "도서 싫어요 취소"
          : reaction === "like"
          ? "도서 좋아요"
          : "도서 싫어요",
        value: 1,
        custom_parameter: bookTitle,
        reaction_type: isCanceling ? "cancel" : reaction,
      });
    }

    // 상태 업데이트 (취소인 경우 null로 설정)
    setBookReactions((prev) => ({
      ...prev,
      [bookIndex]: isCanceling ? null : reaction,
    }));

    // API 호출하여 서버에 저장
    if (currentRecommendationId) {
      try {
        // 현재 책의 bookRecommendationBookId 가져오기
        const currentBook = displayBooks[bookIndex];
        const bookRecommendationBookId = currentBook?.bookRecommendationBookId;

        if (!bookRecommendationBookId) {
          error("bookRecommendationBookId가 없어 API 호출을 건너뜁니다.");
          return;
        }

        let apiResult;
        if (isCanceling) {
          // 취소 API 호출 (좋아요/싫어요 모두 취소)
          apiResult = await cancelBookReaction(
            currentRecommendationId,
            bookRecommendationBookId
          );
        } else {
          // 좋아요/싫어요 API 호출
          apiResult =
            reaction === "like"
              ? await likeBookRecommendation(
                  currentRecommendationId,
                  bookRecommendationBookId
                )
              : await dislikeBookRecommendation(
                  currentRecommendationId,
                  bookRecommendationBookId
                );
        }

        if (apiResult.success) {
          log(
            isCanceling
              ? `${
                  reaction === "like" ? "좋아요" : "싫어요"
                } 취소 API 호출 성공:`
              : `${reaction === "like" ? "좋아요" : "싫어요"} API 호출 성공:`,
            bookTitle
          );
        } else {
          error(
            isCanceling
              ? `${
                  reaction === "like" ? "좋아요" : "싫어요"
                } 취소 API 호출 실패:`
              : `${reaction === "like" ? "좋아요" : "싫어요"} API 호출 실패:`,
            apiResult.error
          );
        }
      } catch (error) {
        error(
          isCanceling
            ? `${
                reaction === "like" ? "좋아요" : "싫어요"
              } 취소 API 호출 중 오류:`
            : `${reaction === "like" ? "좋아요" : "싫어요"} API 호출 중 오류:`,
          error
        );
      }
    } else {
      error("추천 결과 ID가 없어 API 호출을 건너뜁니다.");
    }
  };

  // 현재 표시할 책 목록 (스트리밍 중이면 streamingBooks, 완료되면 books)
  const displayBooks = loading ? streamingBooks : books;

  // TypingAnimation 완료 콜백 메모이제이션.
  const handleTypingComplete = useCallback(() => {
    setShowProgressAfterMent(true);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#07031e] via-[#07031e] to-[#59ffc3]/40 flex">
      {/* 왼쪽 사이드바 - 데스크톱에서만 표시 */}
      <div
        className={`hidden md:block ${
          showHistorySidebar ? "w-80" : "w-16"
        } bg-gray-900 border-r border-gray-700 flex flex-col min-h-screen transition-all duration-300 ease-in-out`}
      >
        {/* 사이드바 헤더 */}
        <div
          className={`border-b border-gray-700 ${
            showHistorySidebar ? "p-4" : "p-2"
          }`}
        >
          <div className="flex items-center justify-between h-full">
            {showHistorySidebar ? (
              <>
                <h3 className="text-lg text-white font-bold">추천 히스토리</h3>
                <button
                  onClick={() => setShowHistorySidebar(false)}
                  className="text-gray-400 hover:text-gray-200 transition-colors"
                  title="히스토리 숨기기"
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowHistorySidebar(true)}
                className="w-full text-gray-400 hover:text-gray-200 transition-colors flex justify-center"
                title="히스토리 보기"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* 히스토리 목록 */}
        {showHistorySidebar && (
          <>
            <div className="p-4 flex-1 overflow-y-auto w-xs">
              {historyLoading ? (
                <div className="flex items-center justify-center py-8 h-full">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                  <span className="ml-2 text-sm text-white">
                    히스토리 불러오는 중...
                  </span>
                </div>
              ) : history.length === 0 ? (
                <div className="flex items-center justify-center py-8 h-full">
                  <p className="text-white text-sm">
                    아직 추천 히스토리가 없습니다.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleHistoryClick(item)}
                      className="p-3 rounded-lg cursor-pointer hover:bg-gray-800 transition-colors border border-gray-600 relative group flex flex-col justify-center"
                    >
                      <button
                        onClick={(e) => handleDeleteHistory(e, item.id)}
                        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                        title="삭제"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                      </button>
                      <p className="text-sm font-medium text-white line-clamp-2 mb-1 pr-6 break-words">
                        {item.prompt}
                      </p>
                      {item.ment && (
                        <p className="text-xs text-gray-300 mb-1 pr-6 line-clamp-1 break-words">
                          {item.ment}
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mb-2">
                        {item.books.length}권의 책 • {item.timestamp}
                      </p>
                      <div className="flex flex-wrap gap-1 items-center">
                        {item.books.slice(0, 3).map((book, index) => (
                          <span
                            key={index}
                            className="text-xs text-gray-300 border border-gray-700 px-2 py-1 rounded truncate max-w-16 flex items-center"
                          >
                            {book.title}
                          </span>
                        ))}
                        {item.books.length > 3 && (
                          <span className="text-xs text-gray-500 flex items-center">
                            +{item.books.length - 3}권 더
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 전체 삭제 버튼 */}
            {!historyLoading && history.length > 0 && (
              <div className="p-4 border-t border-gray-700">
                <button
                  onClick={handleClearAllHistory}
                  className="w-full text-sm text-red-400 hover:text-red-300 hover:bg-red-900/20 transition-colors font-medium py-2 px-3 rounded-lg"
                >
                  전체 히스토리 삭제
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {/* 메인 콘텐츠 영역 */}
      <div className="flex-1 flex flex-col">
        {/* 헤더 */}
        <header className="shadow-sm">
          <div className="px-6 py-4">
            {/* 데스크톱 헤더 */}
            <div className="hidden md:block">
              <div className="flex justify-center items-center">
                <Logo fill="#FFFFFF" />
              </div>
              <p className="text-center text-lg text-white mt-2">
                당신에게 딱 맞는 📚을 추천해드립니다
              </p>
            </div>

            {/* 모바일 헤더 */}
            <div className="md:hidden">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10"></div>
                <div className="flex flex-col justify-center items-center">
                  <Logo fill="#FFFFFF" className="h-5 w-auto" />
                  <p className="text-center text-xs text-white mt-2">
                    당신에게 딱 맞는 📚을 추천해드립니다
                  </p>
                </div>
                <button
                  onClick={() => setShowHistoryModal(true)}
                  className="w-10 h-10 bg-gray-800 rounded-full flex items-center justify-center hover:bg-gray-700 transition-colors flex-shrink-0 ml-4"
                >
                  <svg
                    className="w-5 h-5 text-gray-300"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* 메인 콘텐츠 */}
        <div className="px-6 py-8 flex-1 overflow-y-auto">
          <div
            className={`mx-auto transition-all duration-300 ease-in-out max-w-4xl`}
          >
            <div className="rounded-lg shadow-lg mb-8">
              <div className="mb-6">
                <h2 className="text-3xl font-bold text-white text-center">
                  어떤 책을 찾고 계신가요?
                </h2>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault(); // form 기본 제출 동작 방지
                  if (prompt.trim()) {
                    handleSubmit(e);
                  }
                }}
                className="space-y-6"
              >
                <div
                  className={`flex border rounded-xl overflow-hidden transition-colors duration-200 ${
                    inputFocused ? "border-[#59ffc3]" : "border-gray-700"
                  }`}
                >
                  <input
                    type="text"
                    id="prompt"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onFocus={() => setInputFocused(true)}
                    onBlur={() => setInputFocused(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault(); // 기본 엔터키 동작 방지
                        if (prompt.trim()) {
                          handleSubmit(e);
                        }
                      }
                    }}
                    placeholder="예: 퇴근길에 10분씩 가볍게 읽을 책"
                    className="flex-1 p-4 border-none focus:outline-none text-lg leading-relaxed font-medium placeholder-gray-400 text-white bg-transparent"
                    disabled={loading}
                  />
                  <button
                    type="submit"
                    disabled={loading || !prompt.trim()}
                    className="bg-[#2157e4] text-[#07031e] disabled:bg-[#1E3A8A] rounded-xl m-2 py-4 px-4 disabled:text-[#07031e] disabled:cursor-not-allowed font-bold transition-colors whitespace-nowrap"
                  >
                    {loading ? (
                      <div className="flex items-center justify-center">
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-[#07031e]"></div>
                      </div>
                    ) : (
                      <Image
                        src="/images/search.png"
                        alt="search"
                        width={20}
                        height={20}
                        className="transform rotate-[20deg] -translate-y-[2px]"
                      />
                    )}
                  </button>
                </div>

                {/* 추천 검색어 섹션 */}
                <div className="mt-6 h-10">
                  <RecommendKeywords onKeywordClick={handleKeywordClick} />
                </div>
              </form>
            </div>

            {/* 추천맨트 표시 */}
            {recommendMent && (
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-6 mb-8">
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0">
                    <svg
                      className="w-6 h-6 text-blue-600"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                      />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-blue-800 mb-2">
                      FLYBOOK AI
                    </h3>
                    <TypingAnimation
                      key={mentKey}
                      text={recommendMent}
                      speed={40}
                      className="text-gray-700 leading-relaxed"
                      onComplete={handleTypingComplete}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 진행 상황 표시 */}
            {loading &&
              status &&
              !status.includes("오류") &&
              !status.includes("문제") &&
              showProgressAfterMent && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-8">
                  <div className="flex items-center space-x-3 justify-center">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
                    <p className="text-blue-800 font-medium text-center">
                      {status}
                    </p>
                  </div>
                </div>
              )}

            {/* 오류 메시지 표시 */}
            {status &&
              (status.includes("오류") ||
                status.includes("문제") ||
                status.includes("과부하") ||
                status.includes("실패")) && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-8">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="flex-shrink-0">
                        <svg
                          className="h-5 w-5 text-red-400"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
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
            <div ref={resultsRef}>
              {displayBooks.length > 0 && (
                <div className="bg-white rounded-lg shadow-lg p-8">
                  <h2 className="text-2xl font-bold text-gray-800 mb-6">
                    추천 도서{" "}
                    {loading && (
                      <span className="text-sm text-gray-500">
                        (검색 중...)
                      </span>
                    )}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {displayBooks.map((book, index) => {
                      const detailHref = ssoActive ? "/sso/go" : book.detailLink;
                      const showDetailLink = Boolean(ssoActive || book.detailLink);
                      return (
                      <div
                        key={index}
                        className="bg-gray-50 rounded-lg p-4 hover:shadow-md transition-shadow"
                      >
                        <div className="flex items-start space-x-4">
                          {book.cover ? (
                            <div className="flex-shrink-0">
                              {showDetailLink ? (
                                <a
                                  href={detailHref}
                                  {...(ssoActive
                                    ? {
                                        target: "_blank",
                                        rel: "noopener noreferrer",
                                        title: "Bookers SSO로 책 상세 보기 (새 창)",
                                      }
                                    : {
                                        target: "_blank",
                                        rel: "noopener noreferrer",
                                        title: "책 상세 보기",
                                      })}
                                >
                                  <Image
                                    src={book.cover}
                                    alt={book.title}
                                    width={80}
                                    height={120}
                                    className="rounded-md shadow-sm"
                                  />
                                </a>
                              ) : (
                                <Image
                                  src={book.cover}
                                  alt={book.title}
                                  width={80}
                                  height={120}
                                  className="rounded-md shadow-sm"
                                />
                              )}
                            </div>
                          ) : (
                            <div className="flex-shrink-0 w-20 h-30 bg-gray-200 rounded-md flex items-center justify-center">
                              <span className="text-gray-400 text-xs">
                                이미지 없음
                              </span>
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              {showDetailLink ? (
                                <a
                                  href={detailHref}
                                  {...(ssoActive
                                    ? {
                                        target: "_blank",
                                        rel: "noopener noreferrer",
                                        className:
                                          "text-lg font-semibold text-gray-900 line-clamp-2 hover:text-[#2157e4] transition-colors cursor-pointer",
                                        title: "Bookers SSO로 책 상세 보기 (새 창)",
                                      }
                                    : {
                                        target: "_blank",
                                        rel: "noopener noreferrer",
                                        className:
                                          "text-lg font-semibold text-gray-900 line-clamp-2 hover:text-[#2157e4] transition-colors cursor-pointer",
                                        title: "책 상세 보기",
                                      })}
                                >
                                  {book.title}
                                </a>
                              ) : (
                                <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">
                                  {book.title}
                                </h3>
                              )}
                            </div>
                            <p className="text-sm text-gray-600 mb-2">
                              {book.author}
                            </p>
                            <p className="text-xs text-gray-500 mb-1">
                              {book.publisher}
                            </p>
                            <p className="text-xs text-gray-500 mb-1">
                              {book.pubDate}
                            </p>
                            {book.page && (
                              <p className="text-xs text-gray-500 mb-1">
                                {book.page}쪽
                              </p>
                            )}

                            {book.isbn13 && (
                              <p className="text-xs text-gray-500 mb-1">
                                {book.isbn13}
                              </p>
                            )}
                            {book.price && (
                              <p className="text-sm font-medium text-blue-600">
                                {book.price.toLocaleString()}원
                              </p>
                            )}
                          </div>
                        </div>
                        {book.description && (
                          <div className="mt-3">
                            <p
                              className={`text-sm text-gray-700 ${
                                expandedDescriptions[index]
                                  ? ""
                                  : "line-clamp-3"
                              }`}
                            >
                              {book.description}
                            </p>
                            {book.description.length > 100 && (
                              <button
                                onClick={() => toggleDescription(index)}
                                className="mt-2 text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors"
                              >
                                {expandedDescriptions[index]
                                  ? "접기"
                                  : "더보기"}
                              </button>
                            )}
                          </div>
                        )}
                        {book.recommendationReason && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <h4 className="text-sm font-semibold text-blue-600 mb-1">
                              추천 이유
                            </h4>
                            <p className="text-sm text-gray-700 leading-relaxed">
                              {book.recommendationReason}
                            </p>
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
                              <svg
                                className="w-4 h-4 mr-1"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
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

                        {/* 좋아요/싫어요 버튼 - 백엔드 저장 완료 후에만 표시 */}
                        {currentRecommendationId &&
                          book.bookRecommendationBookId && (
                            <div className="mt-3 pt-3 border-t border-gray-200">
                              <div className="flex items-center justify-center space-x-4">
                                <button
                                  onClick={() =>
                                    handleBookReaction(
                                      index,
                                      book.title,
                                      "like"
                                    )
                                  }
                                  className={`${
                                    bookReactions[index] === "like"
                                      ? "text-[#2157e4]"
                                      : "text-gray-400"
                                  } hover:bg-gray-300 cursor-pointer rounded-lg flex items-center justify-center touch:w-10 h-8 w-8 transition-all duration-200`}
                                  aria-label="좋아요버튼"
                                >
                                  {bookReactions[index] === "like" ? (
                                    // 좋아요를 눌렀을 때의 아이콘
                                    <svg
                                      width="20"
                                      height="20"
                                      viewBox="0 0 20 20"
                                      fill="currentColor"
                                      xmlns="http://www.w3.org/2000/svg"
                                      className="icon"
                                    >
                                      <path d="M10.4933 2.24145C10.6705 1.93631 11.0263 1.77698 11.3766 1.84591C12.9688 2.15921 13.9371 3.75763 13.4595 5.28453L12.7524 7.66797H14.0805C16.2694 7.66797 17.8591 9.71567 17.2831 11.7933L16.1515 15.7534C15.7576 17.1743 14.4458 18.16 12.9488 18.16L7.97157 18.16C7.0564 18.1583 6.31505 17.4278 6.31505 16.527V7.66797H6.93102C7.22884 7.66797 7.50382 7.38853 7.65157 7.13413L10.4933 2.24145Z"></path>
                                      <path d="M4.98959 7.66797C3.61457 7.66797 2.66748 8.80749 2.66748 10.1603V15.7534C2.66748 17.1062 3.61457 18.16 4.98959 18.16H5.4337C5.15125 17.6796 4.98959 17.1219 4.98959 16.527V7.66797Z"></path>
                                    </svg>
                                  ) : (
                                    // 좋아요를 안 눌렀을 때의 아이콘 (기존 아이콘)
                                    <svg
                                      width="20"
                                      height="20"
                                      viewBox="0 0 20 20"
                                      fill="currentColor"
                                      xmlns="http://www.w3.org/2000/svg"
                                      className="icon"
                                    >
                                      <path d="M10.9153 1.83987L11.2942 1.88772L11.4749 1.91507C13.2633 2.24201 14.4107 4.01717 13.9749 5.78225L13.9261 5.95901L13.3987 7.6719C13.7708 7.67575 14.0961 7.68389 14.3792 7.70608C14.8737 7.74486 15.3109 7.82759 15.7015 8.03323L15.8528 8.11819C16.5966 8.56353 17.1278 9.29625 17.3167 10.1475L17.347 10.3096C17.403 10.69 17.3647 11.0832 17.2835 11.5098C17.2375 11.7517 17.1735 12.0212 17.096 12.3233L16.8255 13.3321L16.4456 14.7276C16.2076 15.6001 16.0438 16.2356 15.7366 16.7305L15.595 16.9346C15.2989 17.318 14.9197 17.628 14.4866 17.8408L14.2982 17.9258C13.6885 18.1774 12.9785 18.1651 11.9446 18.1651H7.33331C6.64422 18.1651 6.08726 18.1657 5.63702 18.1289C5.23638 18.0962 4.87565 18.031 4.53936 17.8867L4.39679 17.8203C3.87576 17.5549 3.43916 17.151 3.13507 16.6553L3.013 16.4366C2.82119 16.0599 2.74182 15.6541 2.7044 15.1963C2.66762 14.7461 2.66827 14.1891 2.66827 13.5V11.667C2.66827 10.9349 2.66214 10.4375 2.77569 10.0137L2.83722 9.81253C3.17599 8.81768 3.99001 8.05084 5.01397 7.77639L5.17706 7.73928C5.56592 7.66435 6.02595 7.66799 6.66632 7.66799C6.9429 7.66799 7.19894 7.52038 7.33624 7.2803L10.2562 2.16995L10.3118 2.08792C10.4544 1.90739 10.6824 1.81092 10.9153 1.83987ZM7.33136 14.167C7.33136 14.9841 7.33714 15.2627 7.39386 15.4746L7.42999 15.5918C7.62644 16.1686 8.09802 16.6134 8.69171 16.7725L8.87042 16.8067C9.07652 16.8323 9.38687 16.835 10.0003 16.835H11.9446C13.099 16.835 13.4838 16.8228 13.7903 16.6963L13.8997 16.6465C14.1508 16.5231 14.3716 16.3444 14.5433 16.1221L14.6155 16.0166C14.7769 15.7552 14.8968 15.3517 15.1624 14.378L15.5433 12.9824L15.8079 11.9922C15.8804 11.7102 15.9368 11.4711 15.9769 11.2608C16.0364 10.948 16.0517 10.7375 16.0394 10.5791L16.0179 10.4356C15.9156 9.97497 15.641 9.57381 15.2542 9.31253L15.0814 9.20999C14.9253 9.12785 14.6982 9.06544 14.2747 9.03225C13.8477 8.99881 13.2923 8.99807 12.5003 8.99807C12.2893 8.99807 12.0905 8.89822 11.9651 8.72854C11.8398 8.55879 11.8025 8.33942 11.8646 8.13772L12.6556 5.56741L12.7054 5.36331C12.8941 4.35953 12.216 3.37956 11.1878 3.2178L8.49054 7.93948C8.23033 8.39484 7.81431 8.72848 7.33136 8.88967V14.167ZM3.99835 13.5C3.99835 14.2111 3.99924 14.7044 4.03058 15.0879C4.06128 15.4636 4.11804 15.675 4.19854 15.833L4.26886 15.959C4.44517 16.2466 4.69805 16.4808 5.0003 16.6348L5.13019 16.6905C5.27397 16.7419 5.46337 16.7797 5.74542 16.8028C5.97772 16.8217 6.25037 16.828 6.58722 16.8311C6.41249 16.585 6.27075 16.3136 6.1712 16.0215L6.10968 15.8194C5.99614 15.3956 6.00128 14.899 6.00128 14.167V9.00296C5.79386 9.0067 5.65011 9.01339 5.53741 9.02737L5.3587 9.06057C4.76502 9.21965 4.29247 9.66448 4.09601 10.2412L4.06085 10.3584C4.00404 10.5705 3.99835 10.8493 3.99835 11.667V13.5Z"></path>
                                    </svg>
                                  )}
                                </button>
                                <button
                                  onClick={() =>
                                    handleBookReaction(
                                      index,
                                      book.title,
                                      "dislike"
                                    )
                                  }
                                  className={`text-gray-400 hover:bg-gray-300 cursor-pointer rounded-lg flex items-center justify-center touch:w-10 h-8 w-8 transition-all duration-200`}
                                  aria-label="싫어요버튼"
                                >
                                  <span className="flex items-center justify-center touch:w-10 h-8 w-8">
                                    {bookReactions[index] === "dislike" ? (
                                      // 싫어요를 눌렀을 때의 아이콘
                                      <svg
                                        width="20"
                                        height="20"
                                        viewBox="0 0 20 20"
                                        fill="currentColor"
                                        xmlns="http://www.w3.org/2000/svg"
                                        className="icon"
                                      >
                                        <path d="M9.50881 17.7486C9.33158 18.0537 8.97577 18.213 8.6255 18.1441C7.03327 17.8308 6.06502 16.2324 6.54255 14.7055L7.24966 12.322H5.92157C3.73272 12.322 2.14302 10.2743 2.71895 8.1967L3.85063 4.23665C4.2445 2.81575 5.55627 1.83 7.05325 1.83L12.0305 1.83C12.9457 1.83174 13.687 2.56219 13.687 3.463V12.322H13.0711C12.7732 12.322 12.4983 12.6015 12.3505 12.8559L9.50881 17.7486Z"></path>
                                        <path d="M15.0125 12.322C16.3875 12.322 17.3346 11.1825 17.3346 9.8297V4.23665C17.3346 2.88384 16.3875 1.83 15.0125 1.83H14.5684C14.8508 2.31039 15.0125 2.86812 15.0125 3.463V12.322Z"></path>
                                      </svg>
                                    ) : (
                                      // 싫어요를 안 눌렀을 때의 아이콘 (기존 복잡한 아이콘)
                                      <svg
                                        width="20"
                                        height="20"
                                        viewBox="0 0 20 20"
                                        fill="currentColor"
                                        xmlns="http://www.w3.org/2000/svg"
                                        className="icon"
                                      >
                                        <path d="M12.6687 5.83304C12.6687 5.22006 12.6649 4.91019 12.6394 4.70413L12.6062 4.52542C12.4471 3.93179 12.0022 3.45922 11.4255 3.26272L11.3083 3.22757C11.0963 3.17075 10.8175 3.16507 9.99974 3.16507H8.0554C7.04558 3.16507 6.62456 3.17475 6.32982 3.26175L6.2097 3.30374C5.95005 3.41089 5.71908 3.57635 5.53392 3.78616L5.45677 3.87796C5.30475 4.0748 5.20336 4.33135 5.03392 4.91702L4.83763 5.6221L4.45677 7.01761C4.24829 7.78204 4.10326 8.31846 4.02318 8.73929C3.94374 9.15672 3.94298 9.39229 3.98119 9.56448L4.03587 9.75784C4.18618 10.1996 4.50043 10.5702 4.91771 10.7901L5.05052 10.8477C5.20009 10.9014 5.40751 10.9429 5.72533 10.9678C6.15231 11.0012 6.70771 11.002 7.49974 11.002C7.71076 11.002 7.90952 11.1018 8.0349 11.2715C8.14465 11.4201 8.18683 11.6067 8.15404 11.7862L8.13548 11.8623L7.34447 14.4326C7.01523 15.5033 7.71404 16.6081 8.81126 16.7813L11.5095 12.0606L11.5827 11.9405C11.8445 11.5461 12.2289 11.2561 12.6687 11.1094V5.83304ZM17.3318 8.33304C17.3318 8.97366 17.3364 9.43432 17.2615 9.82327L17.2234 9.98538C16.949 11.0094 16.1821 11.8233 15.1872 12.1621L14.9861 12.2237C14.5624 12.3372 14.0656 12.3321 13.3337 12.3321C13.0915 12.3321 12.8651 12.4453 12.7204 12.6348L12.6638 12.7198L9.74388 17.8301C9.61066 18.0631 9.35005 18.1935 9.08372 18.1602L8.70579 18.1123C6.75379 17.8682 5.49542 15.9213 6.07396 14.041L6.60033 12.3272C6.22861 12.3233 5.90377 12.3161 5.62083 12.294C5.18804 12.26 4.79914 12.1931 4.44701 12.0391L4.29857 11.9668C3.52688 11.5605 2.95919 10.8555 2.72533 10.0205L2.68333 9.85257C2.58769 9.42154 2.62379 8.97768 2.71654 8.49026C2.80865 8.00634 2.97082 7.41139 3.17357 6.668L3.55443 5.27249L3.74583 4.58011C3.9286 3.94171 4.10186 3.45682 4.40404 3.06546L4.53685 2.9053C4.85609 2.54372 5.25433 2.25896 5.70189 2.07425L5.93626 1.99222C6.49455 1.82612 7.15095 1.83499 8.0554 1.83499H12.6667C13.3558 1.83499 13.9128 1.83434 14.363 1.87112C14.8208 1.90854 15.2266 1.98789 15.6033 2.17972L15.821 2.30179C16.317 2.6059 16.7215 3.04226 16.987 3.56351L17.0535 3.70608C17.1977 4.04236 17.2629 4.40311 17.2956 4.80374C17.3324 5.25398 17.3318 5.81094 17.3318 6.50003V8.33304ZM13.9978 10.9961C14.3321 10.9901 14.5013 10.977 14.6413 10.9395L14.7585 10.9033C15.3353 10.7069 15.7801 10.2353 15.9392 9.64163L15.9724 9.46292C15.998 9.25682 16.0017 8.94657 16.0017 8.33304V6.50003C16.0017 5.78899 16.0008 5.29566 15.9695 4.91214C15.9464 4.6301 15.9086 4.44069 15.8572 4.2969L15.8015 4.16702C15.6475 3.86478 15.4133 3.6119 15.1257 3.43558L14.9997 3.36526C14.8418 3.28477 14.6302 3.228 14.2546 3.19729C14.0221 3.1783 13.7491 3.17109 13.4118 3.168C13.6267 3.47028 13.7914 3.81126 13.8904 4.18069L13.9275 4.34378C13.981 4.62163 13.9947 4.93582 13.9978 5.3262V10.9961Z"></path>
                                      </svg>
                                    )}
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                      </div>
                    );
                    })}
                  </div>
                </div>
              )}

              {/* 텍스트 형태의 추천 결과 */}
              {!loading && recommendations && displayBooks.length === 0 && (
                <div className="bg-white rounded-lg shadow-lg p-8">
                  <h2 className="text-2xl font-bold text-gray-800 mb-6">
                    추천 도서
                  </h2>
                  <div className="prose max-w-none">
                    <div className="text-center py-8">
                      <p className="text-gray-600 text-lg">
                        죄송합니다. 현재 추천할 책이 없습니다.
                      </p>
                      <p className="text-gray-500 mt-2">
                        다른 검색어로 다시 시도해보세요.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* 히스토리 모달 - 모바일에서만 표시 */}
      {showHistoryModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-gray-900 rounded-lg shadow-xl w-full max-w-md max-h-[80vh] overflow-hidden border border-gray-700">
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <h3 className="text-lg font-bold text-white">추천 히스토리</h3>
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setShowHistoryModal(false)}
                  className="text-gray-400 hover:text-gray-200 transition-colors"
                >
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
              {historyLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                  <span className="ml-2 text-sm text-white">
                    히스토리 불러오는 중...
                  </span>
                </div>
              ) : history.length === 0 ? (
                <p className="text-white text-sm">
                  아직 추천 히스토리가 없습니다.
                </p>
              ) : (
                <div className="space-y-3">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleHistoryClick(item)}
                      className="p-3 rounded-lg cursor-pointer hover:bg-gray-800 transition-colors border border-gray-600 relative group"
                    >
                      <button
                        onClick={(e) => handleDeleteHistory(e, item.id)}
                        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                        title="삭제"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                      </button>
                      <p className="text-sm font-medium text-white line-clamp-2 mb-1 pr-6 break-words">
                        {item.prompt}
                      </p>
                      {item.ment && (
                        <p className="text-xs text-gray-300 mb-1 pr-6 line-clamp-1 break-words">
                          {item.ment}
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mb-2">
                        {item.books.length}권의 책 • {item.timestamp}
                      </p>
                      <div className="flex flex-wrap gap-1 items-center">
                        {item.books.slice(0, 3).map((book, index) => (
                          <span
                            key={index}
                            className="text-xs text-gray-300 border border-gray-700 px-2 py-1 rounded truncate max-w-16 flex items-center"
                          >
                            {book.title}
                          </span>
                        ))}
                        {item.books.length > 3 && (
                          <span className="text-xs text-gray-500 flex items-center">
                            +{item.books.length - 3}권 더
                          </span>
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
