'use client';

import { useEffect, useRef } from 'react';

export default function VideoPlayer({ isOpen, onVideoEnd }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (isOpen && videoRef.current) {
      videoRef.current.play();
    }
  }, [isOpen]);

  const handleVideoEnded = () => {
    // 비디오가 끝나면 다시 재생
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="flex justify-center mb-8">
      <div className="relative max-w-lg w-full">
        <video
          ref={videoRef}
          className="w-full h-auto rounded-lg shadow-lg"
          onEnded={handleVideoEnded}
          controls={false}
          autoPlay
          muted
        >
          <source src="/mp3/find_book_flybookai.mp4" type="video/mp4" />
          브라우저가 비디오를 지원하지 않습니다.
        </video>
      </div>
    </div>
  );
}
