'use client';

import { useState, useEffect, useRef } from 'react';

export default function TypingAnimation({ text, speed = 50, className = '', onComplete }) {
  const [displayText, setDisplayText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const timeoutRef = useRef(null);

  useEffect(() => {
    if (!text) {
      setDisplayText('');
      setIsTyping(false);
      return;
    }

    setIsTyping(true);
    setDisplayText('');

    let currentIndex = 0;

    const typeNextChar = () => {
      if (currentIndex < text.length) {
        setDisplayText(text.slice(0, currentIndex + 1));
        currentIndex++;

        // 랜덤한 지연 시간 추가 (기본 속도의 0.8~1.2배)
        const randomDelay = speed * (0.8 + Math.random() * 0.4);
        timeoutRef.current = setTimeout(typeNextChar, randomDelay);
      } else {
        setIsTyping(false);
        // 타이핑 애니메이션이 완료되면 onComplete 콜백 호출
        if (onComplete) {
          onComplete();
        }
      }
    };

    typeNextChar();

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [text, speed, onComplete]);

  return (
    <div className={className}>
      <span>{displayText}</span>
      {isTyping && (
        <span className="inline-block w-0.5 h-[0.95em] min-h-[10px] max-h-[14px] align-text-bottom bg-blue-600 ml-0.5 animate-blink" />
      )}
    </div>
  );
}
