import { useState, useRef, useEffect } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';

// ---------------------------------------------------------
// REFINED BUBBLE CONFIGURATION FOR INSIDE THE BAR
// ---------------------------------------------------------
// Shrunk sizes (2px - 5px) and faster duration (0.8s - 1.5s) to match the 20px bar height
const bubbleData = Array.from({ length: 10 }).map((_, i) => ({
  size: `${2 + Math.random() * 3}px`, 
  // Position percentage will now be relative to the "rest of the bar" layer
  left: `${5 + Math.random() * 90}%`, 
  duration: `${0.8 + Math.random() * 0.7}s`, 
  delay: `${Math.random() * 1.5}s`, 
  sway: `${-3 + Math.random() * 6}px`, 
}));

function App() {
  const [isConverting, setIsConverting] = useState(false);
  const [videoUrl, setVideoUrl] = useState(null);
  const [statusText, setStatusText] = useState("");
  const [progress, setProgress] = useState(0);
  const ffmpegRef = useRef(new FFmpeg());
  const totalFramesRef = useRef(0);

  useEffect(() => {
    const ffmpeg = ffmpegRef.current;
    
    ffmpeg.on('log', ({ message }) => {
      const match = message.match(/frame=\s*(\d+)/);
      if (match && totalFramesRef.current > 0) {
        const currentFrame = parseInt(match[1], 10);
        const percent = Math.min(99, Math.round((currentFrame / totalFramesRef.current) * 100));
        setProgress(percent);
      }
    });

    ffmpeg.on('progress', ({ progress }) => {
      if (progress === 1) {
        setProgress(100);
      }
    });
  }, []);

  const convertToVideo = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setIsConverting(true);
    setVideoUrl(null);
    setProgress(0); 
    const ffmpeg = ffmpegRef.current;

    try {
      setStatusText("Loading video engine...");
      if (!ffmpeg.loaded) {
        await ffmpeg.load();
      }

      setStatusText(`Loading ${files.length} images into memory...`);
      files.sort((a, b) => a.name.localeCompare(b.name));
      
      for (let i = 0; i < files.length; i++) {
        const fileName = `${i + 1}.jpg`; 
        await ffmpeg.writeFile(fileName, await fetchFile(files[i]));
      }

      totalFramesRef.current = files.length * 30;
      setStatusText("Stitching images into MP4...");

      await ffmpeg.exec([
        '-framerate', '1', 
        '-i', '%d.jpg', 
        '-c:v', 'libx264', 
        '-r', '30', 
        '-pix_fmt', 'yuv420p', 
        'output.mp4'
      ]);

      setStatusText("Finalizing video...");
      const data = await ffmpeg.readFile('output.mp4');
      const url = URL.createObjectURL(new Blob([data.buffer], { type: 'video/mp4' }));
      setVideoUrl(url);

    } catch (error) {
      console.error("Conversion failed:", error);
      alert("Something went wrong. Check the console.");
    } finally {
      setIsConverting(false);
      setStatusText("");
      totalFramesRef.current = 0;
    }
  };

  return (
    <>
      <style>
        {`
          .internal-bubble {
            position: absolute;
            border-radius: 50%;
            /* 1. PURPLE COLOR UPDATE: Translucent version of the base purple #673ab7 */
            background-color: rgba(103, 58, 183, 0.65); 
            bottom: -5px; 
            animation-name: bubble-rise;
            animation-timing-function: linear;
            animation-iteration-count: infinite;
            opacity: 0;
          }

          @keyframes bubble-rise {
            0% {
              bottom: -5px;
              transform: translateX(0px);
              opacity: 0;
            }
            20% {
              opacity: 1;
            }
            80% {
              opacity: 1;
            }
            100% {
              bottom: 100%; /* Rises exactly to the top of the 20px bar */
              transform: translateX(var(--bubble-sway));
              opacity: 0;
            }
          }
        `}
      </style>

      <div style={{ textAlign: 'center', marginTop: '50px', fontFamily: 'sans-serif' }}>
        <h1>Photo Slideshow to MP4</h1>
        <p>Select multiple images to create a video (1 second per image).</p>
        
        <div style={{ margin: '20px 0' }}>
          <input 
            type="file" 
            accept="image/jpeg, image/png" 
            multiple 
            onChange={convertToVideo} 
            disabled={isConverting}
          />
        </div>

        {isConverting && (
          <div style={{ marginTop: '20px' }}>
            <p style={{ fontWeight: 'bold', color: '#673ab7', marginBottom: '15px' }}>
              {statusText}
            </p>
            
            {/* THE PROGRESS TRACKER
              This wrapper is exactly 20px tall and handles the clipping boundary.
            */}
            <div style={{ 
              position: 'relative', 
              width: '300px', 
              height: '20px', 
              backgroundColor: '#e0e0e0', 
              borderRadius: '10px', 
              margin: '0 auto', 
              overflow: 'hidden', 
              boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.1)' 
            }}>
              
              {/* 1. Purple Filled Progress Track */}
              <div style={{ 
                width: `${progress}%`, 
                height: '100%', 
                backgroundColor: '#673ab7', 
                transition: 'width 0.1s linear',
                backgroundImage: 'linear-gradient(45deg, rgba(255,255,255,0.15) 25%, transparent 25%, transparent 50%, rgba(255,255,255,0.15) 50%, rgba(255,255,255,0.15) 75%, transparent 75%, transparent)',
                backgroundSize: '20px 20px',
                position: 'absolute',
                top: 0,
                left: 0,
                zIndex: 1
              }}></div>

              {/* 2. Unfilled track layer with bubbles (This is the crucial new step)
                This layer starts from the end of the filled part (left: `${progress}%`) 
                and covers only the un-filled area (width: `${100 - progress}%`).
              */}
              <div style={{
                position: 'absolute',
                top: 0,
                left: `${progress}%`,
                width: `${100 - progress}%`,
                height: '100%',
                overflow: 'hidden', // Important: traps bubbles inside this right-side zone
                zIndex: 2
              }}>
                {bubbleData.map((bubble, index) => (
                  <div
                    key={index}
                    className="internal-bubble"
                    style={{
                      width: bubble.size,
                      height: bubble.size,
                      // These positions (5-95%) are now relative to the un-filled track's width
                      left: bubble.left,
                      animationDuration: bubble.duration,
                      animationDelay: bubble.delay,
                      '--bubble-sway': bubble.sway
                    }}
                  />
                ))}
              </div>
            </div>

            <p style={{ marginTop: '10px', fontSize: '14px', color: '#555' }}>
              {progress}% Complete
            </p>
          </div>
        )}

        {videoUrl && (
          <div style={{ marginTop: '30px' }}>
            <h3>Success! Your slideshow is ready:</h3>
            <video src={videoUrl} controls width="400" style={{ display: 'block', margin: '0 auto', borderRadius: '8px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }} />
            <br />
            <a href={videoUrl} download="photo_slideshow.mp4">
              <button style={{ padding: '10px 20px', fontSize: '16px', cursor: 'pointer', backgroundColor: '#673ab7', color: 'white', border: 'none', borderRadius: '5px', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}>
                Download MP4
              </button>
            </a>
          </div>
        )}
      </div>
    </>
  );
}

export default App;