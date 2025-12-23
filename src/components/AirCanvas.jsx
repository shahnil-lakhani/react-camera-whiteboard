import React, { useRef, useEffect, useState, useCallback } from 'react';
import Webcam from 'react-webcam';
import * as mpHands from '@mediapipe/hands';
import * as mpDrawing from '@mediapipe/drawing_utils';
import * as mpCamera from '@mediapipe/camera_utils';
import { Trash2, Maximize2, Video, VideoOff } from 'lucide-react';
import classNames from 'classnames';

const COLORS = [
    { hex: '#ef4444', name: 'Red' },
    { hex: '#22c55e', name: 'Green' },
    { hex: '#3b82f6', name: 'Blue' },
    { hex: '#eab308', name: 'Yellow' },
    { hex: '#ffffff', name: 'White' },
];

const AirCanvas = () => {
    const webcamRef = useRef(null);
    const canvasRef = useRef(null);
    const [isModelLoaded, setIsModelLoaded] = useState(false);
    const [cameraOn, setCameraOn] = useState(true);

    const [selectedColor, setSelectedColor] = useState(COLORS[2].hex);
    const [isDrawing, setIsDrawing] = useState(false);
    const [debugMode, setDebugMode] = useState(false);

    // Store previous point for drawing
    const prevPointRef = useRef(null);
    const cameraInstanceRef = useRef(null);
    const handsInstanceRef = useRef(null);

    const clearCanvas = () => {
        const canvas = canvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    };

    const onResults = useCallback((results) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const { width, height } = canvas;
        const ctx = canvas.getContext('2d');

        // If debug mode is on, we might want to clear frame to show skeleton clearly
        // But for persistent drawing we generally DON'T clear.
        // However, if we want to show skeleton over drawing, we just draw on top.

        if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
            setIsDrawing(false);
            prevPointRef.current = null;
            return;
        }

        const landmarks = results.multiHandLandmarks[0];

        // Finger Logic
        const indexTip = landmarks[8];
        const indexPip = landmarks[6];
        const middleTip = landmarks[12];
        const middlePip = landmarks[10];

        const isIndexUp = indexTip.y < indexPip.y;
        const isMiddleUp = middleTip.y < middlePip.y;

        // Draw: Index UP, Middle DOWN
        if (isIndexUp && !isMiddleUp) {
            setIsDrawing(true);

            const x = indexTip.x * width;
            const y = indexTip.y * height;

            if (prevPointRef.current) {
                ctx.beginPath();
                ctx.moveTo(prevPointRef.current.x, prevPointRef.current.y);
                ctx.lineTo(x, y);
                ctx.strokeStyle = selectedColor;
                ctx.lineWidth = 4;
                ctx.lineCap = 'round';
                ctx.stroke();
            }

            prevPointRef.current = { x, y };

        } else {
            setIsDrawing(false);
            prevPointRef.current = null;
        }

        if (debugMode) {
            ctx.globalCompositeOperation = 'source-over';
            mpDrawing.drawConnectors(ctx, landmarks, mpHands.HAND_CONNECTIONS, { color: '#00FF00', lineWidth: 1 });
            mpDrawing.drawLandmarks(ctx, landmarks, { color: '#FF0000', lineWidth: 0.5, radius: 2 });
        }
    }, [selectedColor, debugMode]);

    useEffect(() => {
        const hands = new mpHands.Hands({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
            },
        });

        hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 0, // Lite
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5,
        });

        hands.onResults(onResults);
        handsInstanceRef.current = hands;

        return () => {
            if (handsInstanceRef.current) {
                handsInstanceRef.current.close();
            }
        };
    }, [onResults]);

    // Manage Camera Lifecycle
    useEffect(() => {
        if (cameraOn && webcamRef.current && webcamRef.current.video && handsInstanceRef.current) {
            const camera = new mpCamera.Camera(webcamRef.current.video, {
                onFrame: async () => {
                    if (cameraOn && webcamRef.current && webcamRef.current.video) {
                        await handsInstanceRef.current.send({ image: webcamRef.current.video });
                    }
                },
                width: 640,
                height: 480
            });

            camera.start();
            cameraInstanceRef.current = camera;
            setIsModelLoaded(true);
        } else {
            // If camera turned off
            if (cameraInstanceRef.current) {
                // There isn't a direct "stop" on MedipaPipe Utils Camera easily exposed sometimes,
                // but unmounting or stopping internal loop works.
                // Actually Camera utils .start() creates a loop.
                // We can't easily "stop" it without hacking it or just letting it fail.
                // The easiest way to stop processing is the `onFrame` check above.
            }
            if (!cameraOn) {
                setIsModelLoaded(false);
            }
        }
    }, [cameraOn]);

    const handleVideoLoad = (videoNode) => {
        const video = videoNode.target;
        if (video.readyState !== 4) return;
        if (canvasRef.current) {
            canvasRef.current.width = video.videoWidth;
            canvasRef.current.height = video.videoHeight;
        }
    };

    return (
        <div className="main-container">
            <h1 className="header-title">Air Canvas</h1>

            <div className="frame-container">
                {cameraOn ? (
                    <Webcam
                        ref={webcamRef}
                        className="webcam-video"
                        onLoadedMetadata={handleVideoLoad}
                        width={640}
                        height={480}
                        mirrored={false}
                        screenshotFormat="image/jpeg"
                    />
                ) : (
                    <div className="camera-off-placeholder">
                        <VideoOff size={48} />
                        <p style={{ marginTop: '1rem' }}>Camera is Off</p>
                    </div>
                )}

                <canvas ref={canvasRef} className="drawing-canvas" />

                {/* Signature / Watermark */}
                <div className="signature-overlay">
                    Shahnil Lakhani
                </div>

                <div className="debug-status">
                    <div className={`status-dot ${cameraOn ? (isModelLoaded ? '' : 'loading') : 'off'}`} />
                    {cameraOn ? (isModelLoaded ? (isDrawing ? 'Drawing' : 'Ready') : 'Loading AI...') : 'Offline'}
                </div>
            </div>

            <div className="controls-bar">
                <div className="color-picker">
                    {COLORS.map((color) => (
                        <div
                            key={color.name}
                            className={classNames('color-dot', { 'selected': selectedColor === color.hex })}
                            style={{ backgroundColor: color.hex, color: color.hex }}
                            onClick={() => setSelectedColor(color.hex)}
                            title={color.name}
                        />
                    ))}
                </div>

                <div style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.1)', margin: '0 0.5rem' }}></div>

                <button
                    className="control-btn"
                    onClick={() => setCameraOn(!cameraOn)}
                    title={cameraOn ? "Turn Camera Off" : "Turn Camera On"}
                >
                    {cameraOn ? <Video size={20} /> : <VideoOff size={20} />}
                </button>

                <button className="control-btn danger" onClick={clearCanvas} title="Clear Canvas">
                    <Trash2 size={20} />
                </button>

                <button
                    className={classNames('control-btn', { 'active': debugMode })}
                    onClick={() => setDebugMode(!debugMode)}
                    title="Toggle Skeleton"
                >
                    <Maximize2 size={20} />
                </button>
            </div>
        </div>
    );
};

export default AirCanvas;
