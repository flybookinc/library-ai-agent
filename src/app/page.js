"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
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
  const [summaryModalBook, setSummaryModalBook] = useState(null);
  const [summaryModalLoading, setSummaryModalLoading] = useState(false);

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
        currentMentRef.current,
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
                (b) => b.refBookId === book.id,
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
              })),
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
    // 키워드 클릭 시 즉시 검색 실행
    handleSubmit(undefined, keyword);
  };

  const closeSummaryModal = useCallback(() => {
    setSummaryModalBook(null);
  }, []);

  useEffect(() => {
    if (!summaryModalBook) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") closeSummaryModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [summaryModalBook, closeSummaryModal]);

  const handleSubmit = async (e, overridePrompt) => {
    if (e?.preventDefault) e.preventDefault();
    const promptText = (overridePrompt ?? prompt).trim();
    if (!promptText) return;

    // GA 이벤트 트리거
    if (typeof window !== "undefined" && window.gtag) {
      window.gtag("event", "book_recommendation_request", {
        event_category: "engagement",
        event_label: "도서 추천받기",
        value: 1,
        custom_parameter: promptText,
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
          body: JSON.stringify({ prompt: promptText }),
        }),
        fetch("/api/recommend", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prompt: promptText }),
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
            bookRecommendationBookId,
          );
        } else {
          // 좋아요/싫어요 API 호출
          apiResult =
            reaction === "like"
              ? await likeBookRecommendation(
                  currentRecommendationId,
                  bookRecommendationBookId,
                )
              : await dislikeBookRecommendation(
                  currentRecommendationId,
                  bookRecommendationBookId,
                );
        }

        if (apiResult.success) {
          log(
            isCanceling
              ? `${
                  reaction === "like" ? "좋아요" : "싫어요"
                } 취소 API 호출 성공:`
              : `${reaction === "like" ? "좋아요" : "싫어요"} API 호출 성공:`,
            bookTitle,
          );
        } else {
          error(
            isCanceling
              ? `${
                  reaction === "like" ? "좋아요" : "싫어요"
                } 취소 API 호출 실패:`
              : `${reaction === "like" ? "좋아요" : "싫어요"} API 호출 실패:`,
            apiResult.error,
          );
        }
      } catch (error) {
        error(
          isCanceling
            ? `${
                reaction === "like" ? "좋아요" : "싫어요"
              } 취소 API 호출 중 오류:`
            : `${reaction === "like" ? "좋아요" : "싫어요"} API 호출 중 오류:`,
          error,
        );
      }
    } else {
      error("추천 결과 ID가 없어 API 호출을 건너뜁니다.");
    }
  };

  // 현재 표시할 책 목록 (스트리밍 중이면 streamingBooks, 완료되면 books)
  const displayBooks = loading ? streamingBooks : books;
  const isResultsMode =
    loading ||
    Boolean(status) ||
    Boolean(recommendMent) ||
    displayBooks.length > 0 ||
    Boolean(recommendations);

  // TypingAnimation 완료 콜백 메모이제이션.
  const handleTypingComplete = useCallback(() => {
    setShowProgressAfterMent(true);
  }, []);

  return (
    <>
      <div className="min-h-screen bg-white">
        <div className="w-full h-full">
          <div className="mx-auto w-full max-w-[760px] px-5 py-6 md:py-10">
            {!isResultsMode ? (
              <div className="flex flex-col items-center">
                <div className="flex flex-col items-center text-center mb-8">
                  <div className="relative w-[140px] h-[140px] mb-6">
                    <img
                      src="https://images.flybook.kr/file/20260219192848_156628.webp"
                      alt="Flybook AI"
                      className="w-full h-full object-contain drop-shadow-xl"
                    />
                  </div>
                  <h2 className="font-bold text-gray-900 leading-tight break-keep text-[20px] md:text-[24px] mb-3 whitespace-pre-line">
                    플라이북 AI가 당신에게{"\n"}꼭 맞는 책을 찾아드려요!
                  </h2>
                  <p className="text-[14px] text-gray-500 break-keep">
                    지금 어떤 기분인가요? 어떤 책을 찾고 계신지
                    <br />
                    친구에게 말하듯 편안하게 입력해 보세요.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (prompt.trim()) handleSubmit(e);
                  }}
                  className="w-full relative animate-in fade-in duration-700 max-w-[600px]"
                >
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="예) 요즘 스트레스 받을 때 읽기 좋은 따뜻한 소설 추천해줘"
                    className={`w-full h-[120px] bg-[#F7F8FA] rounded-[24px] p-4 text-[15px] text-gray-900 placeholder-gray-400 outline-none border-2 transition-all shadow-sm no-scrollbar resize-none ${
                      inputFocused
                        ? "border-[#2157E4] bg-white"
                        : "border-transparent"
                    }`}
                    onFocus={() => setInputFocused(true)}
                    onBlur={() => setInputFocused(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (prompt.trim()) handleSubmit(e);
                      }
                    }}
                    disabled={loading}
                  />
                  <button
                    type="submit"
                    disabled={loading || !prompt.trim()}
                    className="absolute bottom-3 right-3 bg-[#2157e4] text-white px-5 py-2 rounded-full font-bold text-[15px] shadow-lg hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    질문하기
                  </button>
                </form>

                <div className="mt-6 w-full max-w-[600px] animate-in fade-in duration-1000">
                  <p className="text-[14px] font-bold text-gray-400 mb-4 px-1">
                    추천 질문
                  </p>
                  {/* RecommendKeywords uses an absolutely-positioned Swiper; it needs a fixed-height container */}
                  <div className="relative h-10">
                    <RecommendKeywords onKeywordClick={handleKeywordClick} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col w-full">
                <div className="flex flex-col items-center w-full pt-6 pb-2 md:pt-10">
                  <div className="flex items-center justify-center w-full flex-row gap-4 mb-5">
                    <div className="relative w-12 h-12">
                      <img
                        src="https://images.flybook.kr/file/20260219192848_156628.webp"
                        alt="Flybook AI"
                        className="w-full h-full object-contain drop-shadow-xl"
                      />
                    </div>
                    <div className="flex flex-col flex-1 items-start">
                      <h2 className="font-bold text-gray-900 leading-tight break-keep text-[16px]">
                        FLYBOOK AI SEARCH
                      </h2>
                      <p className="text-[12px] text-gray-400">
                        당신을 위해 찾아낸 맞춤 도서입니다
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (prompt.trim()) handleSubmit(e);
                    }}
                    className={`w-full h-12 bg-[#F7F8FA] rounded-[14px] flex items-center px-4 gap-3 border transition-colors cursor-text ${
                      inputFocused
                        ? "border-[#2157E4]"
                        : "border-transparent hover:border-gray-200"
                    }`}
                    onClick={() =>
                      document.getElementById("compact-search-input")?.focus()
                    }
                  >
                    <img
                      src="/images/search.png"
                      alt="search"
                      className="w-[20px] h-[20px] opacity-40 shrink-0"
                    />
                    <input
                      id="compact-search-input"
                      type="text"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="어떤 책을 찾는지 자유롭게 입력해 보세요"
                      className="flex-1 bg-transparent border-none outline-none text-[15px] text-gray-900 placeholder-gray-400 font-medium min-w-0"
                      autoComplete="off"
                      onFocus={() => setInputFocused(true)}
                      onBlur={() => setInputFocused(false)}
                      disabled={loading}
                    />
                    {prompt && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPrompt("");
                          document
                            .getElementById("compact-search-input")
                            ?.focus();
                        }}
                        className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center transition-colors hover:bg-gray-300 shrink-0"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="white"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <line x1="18" y1="6" x2="6" y2="18"></line>
                          <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                      </button>
                    )}
                  </form>
                </div>
              </div>
            )}

            {/* 추천맨트 표시 */}
            {recommendMent && (
              <div className="px-0 mb-10 mt-4">
                <div className="bg-[#EAF2FF] border border-blue-100/50 rounded-[24px] p-[20px] relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-48 h-48 bg-blue-400/5 rounded-full -mr-24 -mt-24 blur-3xl"></div>
                  <div className="flex items-center gap-0 mb-4 relative z-10 -ml-1.5">
                    <img
                      src="https://images.flybook.kr/file/20260403132820_155445.png"
                      alt="Thinking Bot"
                      className="w-[45px] h-[45px] object-contain"
                    />
                    <img
                      src="https://images.flybook.kr/file/20260403132619_670460.png"
                      alt="FLYBOOK AI"
                      className="w-[108px] h-auto object-contain mt-1"
                    />
                  </div>
                  <div className="text-[15px] leading-[1.6] text-gray-700 whitespace-pre-line relative z-10 min-h-[80px]">
                    <TypingAnimation
                      key={mentKey}
                      text={recommendMent}
                      speed={40}
                      className="text-gray-700 leading-relaxed"
                      onComplete={handleTypingComplete}
                    />
                    {mentLoading && (
                      <span className="inline-block w-px h-[0.95em] min-h-[10px] max-h-[14px] bg-blue-500 ml-0.5 animate-pulse align-text-bottom" />
                    )}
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
                <div className="flex flex-col items-center justify-center py-8 px-5">
                  <div className="w-12 h-12 rounded-full border-2 border-blue-200 border-t-blue-500 animate-spin mb-4" />
                  <p className="text-[15px] font-medium text-gray-700 text-center">
                    {status}
                  </p>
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
                <div className="bg-white rounded-[24px] border border-gray-200 shadow-[0_8px_32px_rgba(0,0,0,0.06)] p-6 md:p-8">
                  <h2 className="text-[17px] font-bold text-gray-900 mb-6 flex items-center gap-2">
                    추천 도서{" "}
                    {loading && (
                      <span className="text-[14px] text-gray-400 font-medium">
                        (검색 중...)
                      </span>
                    )}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-5">
                    {displayBooks.map((book, index) => {
                      const detailHref = ssoActive
                        ? "/sso/go"
                        : book.detailLink;
                      const showDetailLink = Boolean(
                        ssoActive || book.detailLink,
                      );
                      return (
                        <div
                          key={index}
                          className="group cursor-pointer border border-gray-200 rounded-[20px] p-4 bg-white"
                        >
                          <div className="flex gap-4 mb-4">
                            <div className="w-[80px] h-[114px] bg-gray-100 rounded-tr-lg rounded-br-lg rounded-l-none overflow-hidden flex-shrink-0 border-y border-r border-gray-100 transition-shadow relative">
                              <div className="absolute inset-y-0 left-0 w-[10px] bg-gradient-to-r from-black/[0.06] to-transparent z-10"></div>
                              {book.cover ? (
                                showDetailLink ? (
                                  <a
                                    href={detailHref}
                                    {...(ssoActive
                                      ? {
                                          target: "_blank",
                                          rel: "noopener noreferrer",
                                          title:
                                            "Bookers SSO로 책 상세 보기 (새 창)",
                                        }
                                      : {
                                          target: "_blank",
                                          rel: "noopener noreferrer",
                                          title: "책 상세 보기",
                                        })}
                                    className="block w-full h-full"
                                  >
                                    <Image
                                      src={book.cover}
                                      alt={book.title}
                                      width={80}
                                      height={114}
                                      className="w-full h-full object-cover"
                                    />
                                  </a>
                                ) : (
                                  <Image
                                    src={book.cover}
                                    alt={book.title}
                                    width={80}
                                    height={114}
                                    className="w-full h-full object-cover"
                                  />
                                )
                              ) : null}
                            </div>

                            <div className="flex flex-col justify-center flex-1 min-w-0">
                              {showDetailLink ? (
                                <a
                                  href={detailHref}
                                  {...(ssoActive
                                    ? {
                                        target: "_blank",
                                        rel: "noopener noreferrer",
                                        title:
                                          "Bookers SSO로 책 상세 보기 (새 창)",
                                      }
                                    : {
                                        target: "_blank",
                                        rel: "noopener noreferrer",
                                        title: "책 상세 보기",
                                      })}
                                  className="font-bold text-gray-900 text-[17px] leading-tight mb-1 line-clamp-2 hover:text-[#2157e4] transition-colors"
                                >
                                  {book.title}
                                </a>
                              ) : (
                                <h4 className="font-bold text-gray-900 text-[17px] leading-tight mb-1 line-clamp-2">
                                  {book.title}
                                </h4>
                              )}

                              <p className="text-[13px] text-gray-500 truncate mb-1.5">
                                {book.author}
                                {book.publisher && ` · ${book.publisher}`}
                              </p>
                              {(book.avgRating || book.bookreadCount) && (
                                <div className="flex flex-col gap-0.5">
                                  {book.avgRating && (
                                    <div className="flex items-center gap-1">
                                      <Image
                                        src="/images/star-on.png"
                                        alt="star"
                                        width={14}
                                        height={14}
                                        className="w-[14px] h-[14px]"
                                      />
                                      <span className="text-[15px] font-bold text-gray-700">
                                        {book.avgRating}
                                      </span>
                                    </div>
                                  )}
                                  {book.bookreadCount && (
                                    <p className="text-[13px] text-gray-400">
                                      이 책을 책장에 담은 사람{" "}
                                      <span className="font-bold text-gray-900">
                                        {book.bookreadCount}
                                      </span>
                                      명
                                    </p>
                                  )}
                                </div>
                              )}
                              {book.pubDate && (
                                <p className="text-[13px] text-gray-400">
                                  {book.pubDate}
                                </p>
                              )}
                            </div>
                          </div>

                          {book.recommendationReason && (
                            <div className="bg-[#F7F8FA] rounded-[16px] p-4">
                              <div className="flex items-center gap-1.5 mb-2">
                                <span className="text-[12px] font-bold text-[#2157e4] bg-[#EAF2FF] px-2 py-1 rounded-[6px]">
                                  추천 이유
                                </span>
                              </div>
                              <p className="text-[15px] text-gray-800 leading-[1.6] break-keep">
                                {book.recommendationReason}
                              </p>
                            </div>
                          )}

                          {book.id && (
                            <div className="mt-3 pt-3 border-t border-gray-200">
                              <button
                                type="button"
                                onClick={async (e) => {
                                  // 카드 내 링크(<a>) 클릭 이벤트가 같이 타는 케이스 방지
                                  e.preventDefault();
                                  e.stopPropagation();

                                  console.log("book", book);
                                  // 요약이 있으면 모달에서 보여준다. (요약 본문이 없으면 가져와서 채운다)
                                  if (book.summaryMarkdown) {
                                    setSummaryModalBook({
                                      ...book,
                                      summaryMarkdown:
                                        book.summaryMarkdown ??
                                        "요약을 불러오는 중입니다...",
                                    });

                                    if (!book.summaryMarkdown) {
                                      setSummaryModalLoading(true);
                                      try {
                                        const res = await fetch(
                                          `/api/book-ai-summary?bookId=${encodeURIComponent(
                                            book.id,
                                          )}`,
                                          { cache: "no-store" },
                                        );
                                        const json = await res.json();
                                        const summary =
                                          json?.ok && json?.summary
                                            ? json.summary
                                            : null;
                                        if (summary) {
                                          setSummaryModalBook((prev) =>
                                            prev && prev.id === book.id
                                              ? {
                                                  ...prev,
                                                  summaryMarkdown: summary,
                                                }
                                              : prev,
                                          );
                                        }
                                      } catch (e) {
                                        // ignore; fallback below
                                      } finally {
                                        setSummaryModalLoading(false);
                                      }
                                    }
                                    return;
                                  }

                                  // 요약이 없으면 기존 summary 페이지를 새 탭으로 연다.
                                  window.open(
                                    `https://www.flybook.kr/book/${book.id}/summary`,
                                    "_blank",
                                    "noopener,noreferrer",
                                  );
                                }}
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
                              </button>
                            </div>
                          )}

                          {/* 좋아요/싫어요 버튼 제거 */}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 텍스트 형태의 추천 결과 */}
              {!loading && recommendations && displayBooks.length === 0 && (
                <div className="bg-white rounded-[24px] border border-gray-200 shadow-[0_8px_32px_rgba(0,0,0,0.06)] p-6 md:p-8">
                  <h2 className="text-[17px] font-bold text-gray-900 mb-6">
                    추천 도서
                  </h2>
                  <div className="text-center py-8">
                    <p className="text-gray-600 text-[15px]">
                      죄송합니다. 현재 추천할 책이 없습니다.
                    </p>
                    <p className="text-gray-500 mt-2 text-[14px]">
                      다른 검색어로 다시 시도해보세요.
                    </p>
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

      {/* 책 요약 모달 */}
      {summaryModalBook && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeSummaryModal();
          }}
        >
          <div className="bg-white rounded-[20px] shadow-xl w-full max-w-[760px] max-h-[85vh] overflow-hidden border border-gray-200">
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <div className="min-w-0">
                <p className="text-[13px] text-gray-500">AI 책 요약</p>
                <h3 className="text-[16px] font-semibold text-gray-900 truncate">
                  {summaryModalBook.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeSummaryModal}
                className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-600"
                aria-label="닫기"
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
            </div>

            <div className="p-5 md:p-6 pb-8 md:pb-10 overflow-y-auto max-h-[calc(85vh-64px)]">
              {summaryModalLoading && (
                <p className="text-[13px] text-gray-500 mb-3">
                  요약을 불러오는 중입니다...
                </p>
              )}
              <div className="markdown-viewer">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {String(summaryModalBook.summaryMarkdown || "")}
                </ReactMarkdown>
              </div>
            </div>
          </div>

          <style>{`
            .markdown-viewer {
              font-size: 15px;
              line-height: 1.7;
              color: #374151;
              word-break: keep-all;
            }
            .markdown-viewer p { margin-bottom: 0.875em; }
            .markdown-viewer p:last-child { margin-bottom: 0; }
            .markdown-viewer strong { font-weight: 600; color: #111827; }
            .markdown-viewer em { font-style: italic; }
            .markdown-viewer h1, .markdown-viewer h2, .markdown-viewer h3, .markdown-viewer h4 {
              font-weight: 700; color: #111827; margin-top: 1.25em; margin-bottom: 0.5em; line-height: 1.35;
            }
            .markdown-viewer h1 { font-size: 1.25rem; }
            .markdown-viewer h2 { font-size: 1.125rem; }
            .markdown-viewer h3, .markdown-viewer h4 { font-size: 1rem; }
            .markdown-viewer h1:first-child, .markdown-viewer h2:first-child,
            .markdown-viewer h3:first-child, .markdown-viewer h4:first-child { margin-top: 0; }
            .markdown-viewer ul, .markdown-viewer ol { margin: 0.75em 0; padding-left: 1.5em; }
            .markdown-viewer ul { list-style-type: disc; }
            .markdown-viewer ol { list-style-type: decimal; }
            .markdown-viewer li { margin-bottom: 0.375em; }
            .markdown-viewer li p { margin-bottom: 0.375em; }
            .markdown-viewer blockquote {
              margin: 1em 0; padding-left: 1em; border-left: 4px solid #3B82F6;
              color: #4B5563; font-style: italic;
            }
            .markdown-viewer code {
              font-size: 0.9em; padding: 0.15em 0.4em; background: #F3F4F6;
              border-radius: 0.25rem; color: #1F2937; font-family: ui-monospace, monospace;
            }
            .markdown-viewer pre {
              margin: 1em 0; padding: 1rem; background: #F9FAFB; border-radius: 0.5rem;
              overflow-x: auto; font-size: 0.9em;
            }
            .markdown-viewer pre code { padding: 0; background: transparent; border-radius: 0; }
            .markdown-viewer a { color: #2563EB; text-decoration: underline; text-underline-offset: 2px; }
            .markdown-viewer a:hover { color: #1D4ED8; }
            .markdown-viewer hr { margin: 1.5em 0; border: none; border-top: 1px solid #E5E7EB; }
          `}</style>
        </div>
      )}
    </>
  );
}
