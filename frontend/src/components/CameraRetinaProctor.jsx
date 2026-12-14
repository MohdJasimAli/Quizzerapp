import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  Eye,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Minimize2,
  Maximize2,
  RefreshCw,
  VideoOff,
} from 'lucide-react';

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

/**
 * CameraRetinaProctor Component
 *
 * Implements:
 * 1. High-precision Retina & Head Tracking (MediaPipe Iris Refinement with calibrated Canvas fallback)
 * 2. Automatic personal neutral-baseline calibration & EMA smoothing (prevents false triggers at rest)
 * 3. Blink immunity so normal eye blinks do not register as vertical gaze deviations
 * 4. Progressive enforcement: 2 warnings, 3rd violation ends test with 0 marks
 */
export const CameraRetinaProctor = ({
  isActive = true,
  onViolation,
  onStatusChange,
  onCameraError,
  requireRetina = true,
  currentViolationCount = 0,
}) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animFrameRef = useRef(null);
  const faceMeshRef = useRef(null);
  const isMountedRef = useRef(true);
  const onViolationRef = useRef(onViolation);
  const onStatusChangeRef = useRef(onStatusChange);
  const onCameraErrorRef = useRef(onCameraError);
  const cameraRetryCountRef = useRef(0);

  useEffect(() => {
    onViolationRef.current = onViolation;
  }, [onViolation]);

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    onCameraErrorRef.current = onCameraError;
  }, [onCameraError]);

  // Status & Tracking State
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [engineType, setEngineType] = useState('initializing'); // 'initializing' | 'mediapipe_iris' | 'canvas_pupil'
  const [gazeDirection, setGazeDirection] = useState('CALIBRATING');
  const [movementDetail, setMovementDetail] = useState('Calibrating eye & head baseline...');
  const [gazeScore, setGazeScore] = useState(100);
  const [warningCountdown, setWarningCountdown] = useState(null);
  const [isMinimized, setIsMinimized] = useState(false);

  // Live Eye Metrics
  const [eyeMetrics, setEyeMetrics] = useState({
    irisX: 0.5,
    irisY: 0.5,
    headYaw: 0.5,
    state: 'CENTER',
  });

  // Calibration, Smoothing & Cooldown Refs
  const baselineSamplesRef = useRef([]);
  const baselineRef = useRef(null); // { irisX, irisY, headYaw, headPitch }
  const fallbackSamplesRef = useRef([]);
  const fallbackBaselineRef = useRef(null); // { pupilX, pupilY, yaw }
  const smoothRef = useRef(null); // EMA smoothed metrics
  const deviationStartRef = useRef(null);
  const violationCooldownRef = useRef(Date.now() + 4500);
  const lastBeepTimeRef = useRef(0);
  const consecutiveSendErrorsRef = useRef(0);

  // 2.0s of sustained head movement or extreme side eye glance triggers a warning/violation
  const SUSTAINED_VIOLATION_MS = 2000;
  const CALIBRATION_FRAMES = 25;

  // Warning chime via Web Audio API
  const playWarningBeep = useCallback(() => {
    const now = Date.now();
    if (now - lastBeepTimeRef.current < 1500) return;
    lastBeepTimeRef.current = now;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(480, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.16);

      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } catch (e) {}
  }, []);

  // 1. Initialize Webcam Stream
  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current
            .play()
            .then(() => {
              setCameraReady(true);
              baselineSamplesRef.current = [];
              baselineRef.current = null;
              fallbackSamplesRef.current = [];
              fallbackBaselineRef.current = null;
              smoothRef.current = null;
              violationCooldownRef.current = Date.now() + 4500;
            })
            .catch((err) => {
              console.error('Video play error:', err);
            });
        };
      }

      stream.getVideoTracks()[0].onended = () => {
        if (!isMountedRef.current) return;
        setCameraReady(false);
        setCameraError('Webcam stream was disconnected or disabled.');
        if (onViolationRef.current && Date.now() > violationCooldownRef.current) {
          onViolationRef.current('camera_disconnected', 'Webcam was disconnected or stopped during assessment');
        }
      };
      cameraRetryCountRef.current = 0;
    } catch (err) {
      console.error('Camera access error:', err);
      if (
        (err.name === 'NotReadableError' || err.name === 'AbortError' || err.name === 'TrackStartError') &&
        cameraRetryCountRef.current < 2
      ) {
        cameraRetryCountRef.current += 1;
        setTimeout(() => {
          if (isMountedRef.current) startCamera();
        }, 500);
        return;
      }

      let errMsg = 'Failed to access webcam. Please allow camera permissions and click Retry.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errMsg = 'Camera permission denied. Please allow camera access in your browser to continue.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errMsg = 'No webcam device found on your system.';
      }
      setCameraError(errMsg);
      if (onCameraErrorRef.current) {
        onCameraErrorRef.current(errMsg);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    if (isActive) {
      startCamera();
    }

    return () => {
      isMountedRef.current = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      if (faceMeshRef.current) {
        try {
          faceMeshRef.current.close();
        } catch (e) {}
      }
    };
  }, [isActive, startCamera]);

  // 2. High-Precision Eye & Head Tracking Engine
  useEffect(() => {
    if (!cameraReady || !videoRef.current || !canvasRef.current) return;

    let isMounted = true;
    let isProcessing = false;
    const offCanvas = document.createElement('canvas');
    offCanvas.width = 160;
    offCanvas.height = 120;
    const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });

    const initEngine = async () => {
      // Wait briefly if CDN script tag is still finishing load
      let waitMs = 0;
      while (typeof window !== 'undefined' && !window.FaceMesh && waitMs < 3000 && isMounted) {
        await new Promise((r) => setTimeout(r, 200));
        waitMs += 200;
      }

      if (!isMounted) return;

      if (typeof window !== 'undefined' && window.FaceMesh) {
        try {
          setEngineType('initializing');
          const mpBase =
            (typeof window !== 'undefined' && window.__MP_FACE_MESH_BASE__) ||
            'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh';
          const faceMesh = new window.FaceMesh({
            locateFile: (file) => `${mpBase}/${file}`,
          });

          faceMesh.setOptions({
            maxNumFaces: 2,
            refineLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });

          faceMesh.onResults((results) => {
            if (!isMounted) return;
            consecutiveSendErrorsRef.current = 0;
            setEngineType('mediapipe_iris');
            processMediaPipeResults(results);
          });

          if (typeof faceMesh.initialize === 'function') {
            await faceMesh.initialize();
          }

          if (!isMounted) return;
          faceMeshRef.current = faceMesh;
          setEngineType('mediapipe_iris');

          const sendFrameLoop = async () => {
            if (!isMounted) return;
            const video = videoRef.current;
            if (!isProcessing && video && video.readyState >= 2 && video.videoWidth > 0) {
              isProcessing = true;
              try {
                await faceMesh.send({ image: video });
              } catch (e) {
                consecutiveSendErrorsRef.current += 1;
                if (consecutiveSendErrorsRef.current > 20) {
                  setEngineType('canvas_pupil');
                  runCanvasEyeTracker();
                }
              } finally {
                isProcessing = false;
              }
            }
            animFrameRef.current = requestAnimationFrame(sendFrameLoop);
          };

          animFrameRef.current = requestAnimationFrame(sendFrameLoop);
          return;
        } catch (err) {
          console.warn('MediaPipe initialization fallback to Canvas CV:', err);
        }
      }

      // Fallback: Calibrated Canvas Centroid Tracker
      setEngineType('canvas_pupil');
      const canvasLoop = () => {
        if (!isMounted) return;
        runCanvasEyeTracker();
        animFrameRef.current = requestAnimationFrame(canvasLoop);
      };
      animFrameRef.current = requestAnimationFrame(canvasLoop);
    };

    // 3A. Process MediaPipe Landmarks with Personal Baseline Calibration & EMA Smoothing
    const processMediaPipeResults = (results) => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const numFaces = results.multiFaceLandmarks?.length || 0;

      if (numFaces === 0) {
        if (!baselineRef.current) {
          handleEyeGazeState('CALIBRATING', 'Align face in camera view to calibrate...', 0);
          renderOverlayHUD(ctx, w, h, null, 'CALIBRATING');
          return;
        }
        handleEyeGazeState('FACE_ABSENT', 'Student face not detected in camera view', 0);
        renderOverlayHUD(ctx, w, h, null, 'FACE_ABSENT');
        return;
      }

      if (numFaces > 1) {
        handleEyeGazeState('MULTIPLE_FACES', 'Multiple people detected in examination view', numFaces);
        renderOverlayHUD(ctx, w, h, null, 'MULTIPLE_FACES');
        return;
      }

      const landmarks = results.multiFaceLandmarks[0];

      // Eye & Iris Landmarks
      const leftInner = landmarks[133];
      const leftOuter = landmarks[33];
      const leftTop = landmarks[159];
      const leftBottom = landmarks[145];
      const leftIris = landmarks[468] || {
        x: (leftInner.x + leftOuter.x) / 2,
        y: (leftTop.y + leftBottom.y) / 2,
      };

      const rightInner = landmarks[362];
      const rightOuter = landmarks[263];
      const rightTop = landmarks[386];
      const rightBottom = landmarks[374];
      const rightIris = landmarks[473] || {
        x: (rightInner.x + rightOuter.x) / 2,
        y: (rightTop.y + rightBottom.y) / 2,
      };

      // Head Landmarks
      const nose = landmarks[1];
      const leftCheek = landmarks[234];
      const rightCheek = landmarks[454];
      const forehead = landmarks[10];
      const chin = landmarks[152];

      const leftEyeWidth = Math.abs(leftOuter.x - leftInner.x) || 0.001;
      const leftIrisRatio = (leftIris.x - Math.min(leftInner.x, leftOuter.x)) / leftEyeWidth;

      const rightEyeWidth = Math.abs(rightOuter.x - rightInner.x) || 0.001;
      const rightIrisRatio = (rightIris.x - Math.min(rightInner.x, rightOuter.x)) / rightEyeWidth;

      const rawIrisX = clamp((leftIrisRatio + rightIrisRatio) / 2, 0, 1);

      const leftEyeHeight = Math.abs(leftBottom.y - leftTop.y) || 0.001;
      const rightEyeHeight = Math.abs(rightBottom.y - rightTop.y) || 0.001;
      const rawIrisY = clamp(
        ((leftIris.y - leftTop.y) / leftEyeHeight + (rightIris.y - rightTop.y) / rightEyeHeight) / 2,
        0,
        1
      );

      const faceWidth = Math.abs(rightCheek.x - leftCheek.x) || 0.001;
      const rawHeadYaw = clamp((nose.x - leftCheek.x) / faceWidth, 0, 1);

      const faceHeight = Math.abs(chin.y - forehead.y) || 0.001;
      const rawHeadPitch = clamp((nose.y - forehead.y) / faceHeight, 0, 1);
      const rawNoseX = clamp(nose.x, 0, 1);
      const rawNoseY = clamp(nose.y, 0, 1);

      // Blink Check (eyelids nearly shut -> do not measure iris displacement)
      const eyeOpenRatio = (leftEyeHeight + rightEyeHeight) / (2 * faceHeight);
      const isBlinking = eyeOpenRatio < 0.014;

      // EMA Smoothing (reduces single-frame landmark jitter)
      if (!smoothRef.current) {
        smoothRef.current = {
          irisX: rawIrisX,
          irisY: rawIrisY,
          headYaw: rawHeadYaw,
          headPitch: rawHeadPitch,
          noseX: rawNoseX,
          noseY: rawNoseY,
        };
      } else {
        const alpha = 0.35;
        smoothRef.current = {
          irisX: smoothRef.current.irisX * (1 - alpha) + rawIrisX * alpha,
          irisY: isBlinking
            ? smoothRef.current.irisY
            : smoothRef.current.irisY * (1 - alpha) + rawIrisY * alpha,
          headYaw: smoothRef.current.headYaw * (1 - alpha) + rawHeadYaw * alpha,
          headPitch: smoothRef.current.headPitch * (1 - alpha) + rawHeadPitch * alpha,
          noseX: smoothRef.current.noseX * (1 - alpha) + rawNoseX * alpha,
          noseY: smoothRef.current.noseY * (1 - alpha) + rawNoseY * alpha,
        };
      }

      const s = smoothRef.current;

      // Auto-Calibrate Baseline Center over first CALIBRATION_FRAMES non-blinking frames
      if (!baselineRef.current) {
        if (!isBlinking) {
          baselineSamplesRef.current.push({ ...s });
        }
        if (baselineSamplesRef.current.length < CALIBRATION_FRAMES) {
          handleEyeGazeState(
            'CALIBRATING',
            `Calibrating sensor (${baselineSamplesRef.current.length}/${CALIBRATION_FRAMES})...`,
            1
          );
          renderOverlayHUD(
            ctx,
            w,
            h,
            {
              leftIris: { x: leftIris.x * w, y: leftIris.y * h },
              rightIris: { x: rightIris.x * w, y: rightIris.y * h },
              leftBox: {
                x: Math.min(leftInner.x, leftOuter.x) * w - 4,
                y: leftTop.y * h - 4,
                w: leftEyeWidth * w + 8,
                h: leftEyeHeight * h + 8,
              },
              rightBox: {
                x: Math.min(rightInner.x, rightOuter.x) * w - 4,
                y: rightTop.y * h - 4,
                w: rightEyeWidth * w + 8,
                h: rightEyeHeight * h + 8,
              },
            },
            'CALIBRATING'
          );
          return;
        }

        const n = baselineSamplesRef.current.length;
        const avg = baselineSamplesRef.current.reduce(
          (acc, cur) => ({
            irisX: acc.irisX + cur.irisX / n,
            irisY: acc.irisY + cur.irisY / n,
            headYaw: acc.headYaw + cur.headYaw / n,
            headPitch: acc.headPitch + cur.headPitch / n,
            noseX: acc.noseX + cur.noseX / n,
            noseY: acc.noseY + cur.noseY / n,
          }),
          { irisX: 0, irisY: 0, headYaw: 0, headPitch: 0, noseX: 0, noseY: 0 }
        );

        // Clamp calibrated baseline within physiological front-facing bounds
        baselineRef.current = {
          irisX: clamp(avg.irisX, 0.38, 0.62),
          irisY: clamp(avg.irisY, 0.35, 0.70),
          headYaw: clamp(avg.headYaw, 0.40, 0.60),
          headPitch: clamp(avg.headPitch, 0.44, 0.66),
          noseX: avg.noseX,
          noseY: avg.noseY,
        };
      }

      const base = baselineRef.current;

      // Balanced Head Restriction (tracks head rotation + wider posture shift)
      // Retina/Eye Restriction ONLY when looking total left or total right (±25%)
      const deltaIrisX = s.irisX - base.irisX;
      const deltaHeadYaw = s.headYaw - base.headYaw;
      const deltaHeadPitch = s.headPitch - base.headPitch;
      const deltaNoseX = s.noseX - base.noseX;
      const deltaNoseY = s.noseY - base.noseY;

      const EYE_ALLOW_X = 0.25;
      const HEAD_ALLOW_YAW = 0.115;
      const HEAD_ALLOW_SHIFT_X = 0.13;
      const HEAD_ALLOW_PITCH = 0.11;
      const HEAD_ALLOW_SHIFT_Y = 0.12;

      let detectedState = 'CENTER';
      let detail = 'Looking directly in front at test screen';

      if (deltaHeadYaw < -HEAD_ALLOW_YAW || deltaNoseX > HEAD_ALLOW_SHIFT_X) {
        detectedState = 'HEAD_TURNED_LEFT';
        detail = 'Head turned or moved left away from screen';
      } else if (deltaHeadYaw > HEAD_ALLOW_YAW || deltaNoseX < -HEAD_ALLOW_SHIFT_X) {
        detectedState = 'HEAD_TURNED_RIGHT';
        detail = 'Head turned or moved right away from screen';
      } else if (deltaHeadPitch > HEAD_ALLOW_PITCH || deltaNoseY > HEAD_ALLOW_SHIFT_Y) {
        detectedState = 'LOOKING_DOWN';
        detail = 'Head tilted down toward phone, notes, or desk';
      } else if (deltaHeadPitch < -0.13 || deltaNoseY < -0.14) {
        detectedState = 'HEAD_MOVED_UP';
        detail = 'Head moved up or away from examination position';
      } else if (!isBlinking && deltaIrisX > EYE_ALLOW_X) {
        detectedState = 'EYES_LOOKING_LEFT';
        detail = 'Eyes turned completely to the left away from screen';
      } else if (!isBlinking && deltaIrisX < -EYE_ALLOW_X) {
        detectedState = 'EYES_LOOKING_RIGHT';
        detail = 'Eyes turned completely to the right away from screen';
      }

      setEyeMetrics({
        irisX: Number(s.irisX.toFixed(2)),
        irisY: Number(s.irisY.toFixed(2)),
        headYaw: Number(s.headYaw.toFixed(2)),
        state: detectedState,
      });

      handleEyeGazeState(detectedState, detail, 1);

      renderOverlayHUD(
        ctx,
        w,
        h,
        {
          leftIris: { x: leftIris.x * w, y: leftIris.y * h },
          rightIris: { x: rightIris.x * w, y: rightIris.y * h },
          leftBox: {
            x: Math.min(leftInner.x, leftOuter.x) * w - 4,
            y: leftTop.y * h - 4,
            w: leftEyeWidth * w + 8,
            h: leftEyeHeight * h + 8,
          },
          rightBox: {
            x: Math.min(rightInner.x, rightOuter.x) * w - 4,
            y: rightTop.y * h - 4,
            w: rightEyeWidth * w + 8,
            h: rightEyeHeight * h + 8,
          },
        },
        detectedState
      );
    };

    // 3B. Calibrated Canvas Centroid Tracker (Fallback if MediaPipe unavailable)
    const runCanvasEyeTracker = () => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video || video.readyState < 2 || video.videoWidth === 0) return;

      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;

      offCtx.drawImage(video, 0, 0, 160, 120);
      const imgData = offCtx.getImageData(0, 0, 160, 120);
      const data = imgData.data;

      let skinPixels = 0;
      let minX = 160,
        maxX = 0,
        minY = 120,
        maxY = 0;
      let sumX = 0,
        sumY = 0;

      for (let y = 8; y < 112; y += 2) {
        for (let x = 12; x < 148; x += 2) {
          const idx = (y * 160 + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          const isSkin =
            r > 35 &&
            g > 18 &&
            b > 10 &&
            r >= g &&
            r - b > 6 &&
            Math.abs(r - g) < 145;

          if (isSkin) {
            skinPixels++;
            sumX += x;
            sumY += y;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      ctx.clearRect(0, 0, w, h);

      const faceW = maxX - minX;
      const faceH = maxY - minY;

      if (skinPixels < 60 || faceW < 18 || faceH < 18) {
        if (!fallbackBaselineRef.current) {
          handleEyeGazeState('CALIBRATING', 'Waiting for clear face alignment...', 0);
          renderOverlayHUD(ctx, w, h, null, 'CALIBRATING');
          return;
        }
        handleEyeGazeState('FACE_ABSENT', 'Student face not detected in camera view', 0);
        renderOverlayHUD(ctx, w, h, null, 'FACE_ABSENT');
        return;
      }

      const cx = sumX / skinPixels;
      const eyeTop = Math.round(minY + faceH * 0.22);
      const eyeBottom = Math.round(minY + faceH * 0.46);
      const leftEyeStart = Math.round(minX + faceW * 0.14);
      const leftEyeEnd = Math.round(minX + faceW * 0.46);
      const rightEyeStart = Math.round(minX + faceW * 0.54);
      const rightEyeEnd = Math.round(minX + faceW * 0.86);

      // Darkness-weighted centroid (stable against eyebrows & single dark pixels)
      const findPupilCentroid = (x1, x2, y1, y2) => {
        let sumLum = 0;
        let count = 0;
        const samples = [];

        for (let y = Math.max(0, y1); y < Math.min(120, y2); y += 2) {
          for (let x = Math.max(0, x1); x < Math.min(160, x2); x += 2) {
            const idx = (y * 160 + x) * 4;
            const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
            sumLum += lum;
            count++;
            samples.push({ x, y, lum });
          }
        }
        if (!count) return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };

        const meanLum = sumLum / count;
        let weightSum = 0;
        let wx = 0;
        let wy = 0;

        for (const pt of samples) {
          if (pt.lum < meanLum) {
            const weight = (meanLum - pt.lum) ** 2;
            wx += pt.x * weight;
            wy += pt.y * weight;
            weightSum += weight;
          }
        }

        if (weightSum === 0) return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
        return { x: wx / weightSum, y: wy / weightSum };
      };

      const leftPupil = findPupilCentroid(leftEyeStart, leftEyeEnd, eyeTop, eyeBottom);
      const rightPupil = findPupilCentroid(rightEyeStart, rightEyeEnd, eyeTop, eyeBottom);

      const leftEyeSpan = leftEyeEnd - leftEyeStart || 1;
      const rightEyeSpan = rightEyeEnd - rightEyeStart || 1;
      const rawPupilX = clamp(
        ((leftPupil.x - leftEyeStart) / leftEyeSpan + (rightPupil.x - rightEyeStart) / rightEyeSpan) / 2,
        0,
        1
      );
      const rawPupilY = clamp(((leftPupil.y + rightPupil.y) / 2 - eyeTop) / (eyeBottom - eyeTop || 1), 0, 1);
      const cy = sumY / skinPixels;
      const rawHeadX = clamp(cx / 160, 0, 1);
      const rawHeadY = clamp(cy / 120, 0, 1);
      const rawYaw = clamp((cx - minX) / (faceW || 1), 0, 1);

      if (!smoothRef.current) {
        smoothRef.current = {
          irisX: rawPupilX,
          irisY: rawPupilY,
          headYaw: rawYaw,
          headPitch: 0.58,
          noseX: rawHeadX,
          noseY: rawHeadY,
        };
      } else {
        const a = 0.18;
        smoothRef.current = {
          irisX: smoothRef.current.irisX * (1 - a) + rawPupilX * a,
          irisY: smoothRef.current.irisY * (1 - a) + rawPupilY * a,
          headYaw: smoothRef.current.headYaw * (1 - a) + rawYaw * a,
          headPitch: 0.58,
          noseX: smoothRef.current.noseX * (1 - a) + rawHeadX * a,
          noseY: smoothRef.current.noseY * (1 - a) + rawHeadY * a,
        };
      }
      const s = smoothRef.current;

      if (!fallbackBaselineRef.current) {
        fallbackSamplesRef.current.push({ ...s });
        if (fallbackSamplesRef.current.length < CALIBRATION_FRAMES) {
          handleEyeGazeState('CALIBRATING', 'Calibrating camera baseline...', 1);
          renderOverlayHUD(ctx, w, h, null, 'CALIBRATING');
          return;
        }
        const n = fallbackSamplesRef.current.length;
        const avg = fallbackSamplesRef.current.reduce(
          (acc, cur) => ({
            irisX: acc.irisX + cur.irisX / n,
            irisY: acc.irisY + cur.irisY / n,
            headYaw: acc.headYaw + cur.headYaw / n,
            noseX: acc.noseX + cur.noseX / n,
            noseY: acc.noseY + cur.noseY / n,
          }),
          { irisX: 0, irisY: 0, headYaw: 0, noseX: 0, noseY: 0 }
        );
        fallbackBaselineRef.current = {
          irisX: clamp(avg.irisX, 0.35, 0.65),
          irisY: clamp(avg.irisY, 0.30, 0.70),
          headYaw: clamp(avg.headYaw, 0.35, 0.65),
          noseX: avg.noseX,
          noseY: avg.noseY,
        };
      }

      const base = fallbackBaselineRef.current;
      const dx = s.irisX - base.irisX;
      const dyaw = s.headYaw - base.headYaw;
      const dHeadX = s.noseX - base.noseX;
      const dHeadY = s.noseY - base.noseY;

      let detectedState = 'CENTER';
      let detail = 'Looking directly in front at test screen';

      if (dyaw < -0.115 || dHeadX > 0.13) {
        detectedState = 'HEAD_TURNED_LEFT';
        detail = 'Head turned or moved left away from screen';
      } else if (dyaw > 0.115 || dHeadX < -0.13) {
        detectedState = 'HEAD_TURNED_RIGHT';
        detail = 'Head turned or moved right away from screen';
      } else if (dHeadY > 0.12) {
        detectedState = 'LOOKING_DOWN';
        detail = 'Head tilted down toward phone, notes, or desk';
      } else if (dHeadY < -0.14) {
        detectedState = 'HEAD_MOVED_UP';
        detail = 'Head moved up away from screen';
      } else if (dx < -0.25) {
        detectedState = 'EYES_LOOKING_LEFT';
        detail = 'Eyes turned completely to the left';
      } else if (dx > 0.25) {
        detectedState = 'EYES_LOOKING_RIGHT';
        detail = 'Eyes turned completely to the right';
      }

      setEyeMetrics({
        irisX: Number(s.irisX.toFixed(2)),
        irisY: Number(s.irisY.toFixed(2)),
        headYaw: Number(s.headYaw.toFixed(2)),
        state: detectedState,
      });

      handleEyeGazeState(detectedState, detail, 1);

      const sx = w / 160;
      const sy = h / 120;

      renderOverlayHUD(
        ctx,
        w,
        h,
        {
          leftIris: { x: leftPupil.x * sx, y: leftPupil.y * sy },
          rightIris: { x: rightPupil.x * sx, y: rightPupil.y * sy },
          leftBox: {
            x: leftEyeStart * sx,
            y: eyeTop * sy,
            w: leftEyeSpan * sx,
            h: (eyeBottom - eyeTop) * sy,
          },
          rightBox: {
            x: rightEyeStart * sx,
            y: eyeTop * sy,
            w: rightEyeSpan * sx,
            h: (eyeBottom - eyeTop) * sy,
          },
        },
        detectedState
      );
    };

    // 4. Render High-Tech Eye & Retina HUD
    const renderOverlayHUD = (ctx, w, h, eyeData, state) => {
      ctx.save();

      const isCalibrating = state === 'CALIBRATING';
      const isNormal = state === 'CENTER' || isCalibrating;
      const themeColor = isCalibrating ? '#38bdf8' : isNormal ? '#10b981' : '#ef4444';

      if (eyeData) {
        [eyeData.leftBox, eyeData.rightBox].forEach((box) => {
          if (!box) return;
          ctx.strokeStyle = themeColor;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(box.x, box.y, box.w, box.h);
          ctx.setLineDash([]);
        });

        [eyeData.leftIris, eyeData.rightIris].forEach((iris) => {
          if (!iris) return;

          ctx.beginPath();
          ctx.arc(iris.x, iris.y, 8, 0, Math.PI * 2);
          ctx.strokeStyle = themeColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(iris.x, iris.y, 3, 0, Math.PI * 2);
          ctx.fillStyle = themeColor;
          ctx.fill();

          ctx.strokeStyle = themeColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(iris.x - 12, iris.y);
          ctx.lineTo(iris.x + 12, iris.y);
          ctx.moveTo(iris.x, iris.y - 12);
          ctx.lineTo(iris.x, iris.y + 12);
          ctx.stroke();
        });

        if (eyeData.leftIris && eyeData.rightIris && !isNormal) {
          const midX = (eyeData.leftIris.x + eyeData.rightIris.x) / 2;
          const midY = (eyeData.leftIris.y + eyeData.rightIris.y) / 2;

          let targetX = midX;
          let targetY = midY;

          if (state.includes('LEFT')) targetX += 45;
          else if (state.includes('RIGHT')) targetX -= 45;
          else if (state.includes('DOWN')) targetY += 35;

          ctx.beginPath();
          ctx.moveTo(midX, midY);
          ctx.lineTo(targetX, targetY);
          ctx.strokeStyle = themeColor;
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(targetX, targetY, 4, 0, Math.PI * 2);
          ctx.fillStyle = themeColor;
          ctx.fill();
        }
      }

      ctx.fillStyle = isNormal ? 'rgba(15, 23, 42, 0.85)' : 'rgba(239, 68, 68, 0.95)';
      ctx.fillRect(6, 6, w - 12, 26);
      ctx.strokeStyle = themeColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(6, 6, w - 12, 26);

      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';

      const bannerText = isCalibrating
        ? '◌ CALIBRATING NEUTRAL GAZE...'
        : state === 'CENTER'
        ? '● RETINA LOCKED: SEEING IN FRONT'
        : `⚠️ NOT IN FRONT: ${state.replace(/_/g, ' ')}`;

      ctx.fillText(bannerText, 12, 23);
      ctx.restore();
    };

    initEngine();

    return () => {
      isMounted = false;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [cameraReady]);

  // 5. Warning Counter & Violation Action
  const handleEyeGazeState = useCallback(
    (state, detail, count) => {
      setGazeDirection(state);
      setMovementDetail(detail);

      const isViolation = state !== 'CENTER' && state !== 'CALIBRATING';

      if (onStatusChangeRef.current) {
        onStatusChangeRef.current({
          gaze: state,
          isViolation,
          detail,
          faceCount: count,
        });
      }

      if (!isViolation) {
        deviationStartRef.current = null;
        setWarningCountdown(null);
        setGazeScore(100);
        return;
      }

      if (Date.now() < violationCooldownRef.current) {
        return;
      }

      playWarningBeep();

      const now = Date.now();
      if (!deviationStartRef.current) {
        deviationStartRef.current = now;
      }

      const elapsed = now - deviationStartRef.current;
      const remainingMs = Math.max(0, SUSTAINED_VIOLATION_MS - elapsed);
      const remainingSec = (remainingMs / 1000).toFixed(1);

      setWarningCountdown(remainingSec);
      setGazeScore(Math.max(5, Math.round((remainingMs / SUSTAINED_VIOLATION_MS) * 100)));

      if (elapsed >= SUSTAINED_VIOLATION_MS) {
        deviationStartRef.current = null;
        setWarningCountdown(null);
        violationCooldownRef.current = Date.now() + 4000;

        let eventType = 'retina_gaze_violation';
        let fullDetails = `Proctoring violation: Student not looking in front (${detail})`;

        if (state.startsWith('HEAD_') || state === 'LOOKING_DOWN') {
          eventType = 'head_movement_violation';
        } else if (state === 'FACE_ABSENT') {
          eventType = 'face_not_detected';
        } else if (state === 'MULTIPLE_FACES') {
          eventType = 'multiple_faces_detected';
        }

        if (onViolationRef.current) {
          onViolationRef.current(eventType, fullDetails);
        }
      }
    },
    [playWarningBeep]
  );

  return (
    <div
      className={`fixed bottom-4 right-4 z-40 transition-all duration-300 ${
        isMinimized ? 'w-56' : 'w-72 sm:w-84'
      }`}
    >
      <div className="glass-panel rounded-2xl border border-slate-700/80 bg-slate-950/95 shadow-2xl shadow-black/80 overflow-hidden backdrop-blur-xl">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/80">
          <div className="flex items-center gap-2">
            <div className="relative">
              <span
                className={`w-2.5 h-2.5 rounded-full block ${
                  gazeDirection === 'CENTER'
                    ? 'bg-emerald-500 animate-pulse'
                    : gazeDirection === 'CALIBRATING'
                    ? 'bg-sky-400 animate-pulse'
                    : 'bg-rose-500 animate-ping'
                }`}
              ></span>
            </div>
            <span className="text-[11px] font-bold text-white tracking-wide uppercase flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-indigo-400" />
              <span>Eye & Retina Proctor</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`text-[9px] font-bold font-mono px-1.5 py-0.5 rounded ${
                currentViolationCount === 0
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                  : currentViolationCount === 1
                  ? 'bg-amber-950 text-amber-300 border border-amber-800'
                  : 'bg-rose-950 text-rose-300 border border-rose-800 animate-pulse'
              }`}
            >
              Warn: {currentViolationCount}/2
            </span>
            <button
              onClick={() => setIsMinimized(!isMinimized)}
              className="text-slate-400 hover:text-white p-1 rounded-md transition"
              title={isMinimized ? 'Expand Camera View' : 'Minimize Camera View'}
            >
              {isMinimized ? (
                <Maximize2 className="w-3.5 h-3.5" />
              ) : (
                <Minimize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Viewport */}
        {!isMinimized && (
          <div className="relative aspect-[4/3] bg-slate-950 overflow-hidden">
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-rose-950/40 border border-rose-500/30">
                <VideoOff className="w-8 h-8 text-rose-400 mb-2" />
                <p className="text-xs font-semibold text-rose-200">{cameraError}</p>
                <button
                  onClick={startCamera}
                  className="mt-3 py-1 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold flex items-center gap-1 transition"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry Camera</span>
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover transform scale-x-[-1]"
                />

                <canvas
                  ref={canvasRef}
                  width={320}
                  height={240}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />

                {/* Sustained Deviation Countdown Overlay */}
                {warningCountdown !== null && (
                  <div className="absolute inset-0 bg-rose-600/40 border-4 border-rose-500 flex flex-col items-center justify-center p-3 text-center animate-pulse z-10">
                    <ShieldAlert className="w-10 h-10 text-white mb-1 drop-shadow-md animate-bounce" />
                    <span className="text-sm font-black text-white uppercase tracking-wider drop-shadow-md">
                      LOOK DIRECTLY IN FRONT!
                    </span>
                    <span className="text-[11px] text-white font-semibold mt-0.5 line-clamp-1">
                      {movementDetail}
                    </span>
                    <span className="text-xs font-bold text-rose-100 mt-1">
                      Integrity Warning in:{' '}
                      <strong className="text-white text-lg font-mono">
                        {warningCountdown}s
                      </strong>
                    </span>
                    <span className="text-[10px] text-amber-200 mt-1 font-semibold">
                      {currentViolationCount === 0 && 'Warning 1 of 2 will be issued'}
                      {currentViolationCount === 1 && 'FINAL WARNING 2 of 2 will be issued'}
                      {currentViolationCount >= 2 && '3RD VIOLATION = DISQUALIFICATION (0 MARKS)'}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Telemetry Bar */}
        <div className="p-2.5 bg-slate-900 border-t border-slate-800 text-[11px] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Gaze Status:</span>
            <span
              className={`font-bold font-mono px-2 py-0.5 rounded text-[10px] uppercase ${
                gazeDirection === 'CENTER'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : gazeDirection === 'CALIBRATING'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse'
              }`}
            >
              {gazeDirection.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-400">Retina Focus:</span>
            <div className="flex items-center gap-2">
              <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    gazeScore > 70
                      ? 'bg-emerald-500'
                      : gazeScore > 40
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  }`}
                  style={{ width: `${gazeScore}%` }}
                ></div>
              </div>
              <span className="font-mono text-slate-300">{gazeScore}%</span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 pt-0.5">
            <span>Iris: {eyeMetrics.irisX} | Yaw: {eyeMetrics.headYaw}</span>
            <span className="text-indigo-400">Eye ±25% L/R | Head ±11.5%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
