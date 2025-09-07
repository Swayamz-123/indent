import React, { useState, useCallback, useMemo } from 'react';
import { GoogleGenerativeAI } from "@google/generative-ai";

// --- Helper Components ---

// Icon component for consistent iconography
const Icon = ({ path, className = "w-6 h-6" }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d={path} />
  </svg>
);

// Loading spinner component
const Spinner = () => (
  <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#22D3EE]"></div>
);

// --- Main App Component ---

const Pdfquiz = () => {
  // --- State Management ---
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState('');
  const [quizContent, setQuizContent] = useState(null);
  const [status, setStatus] = useState('idle'); // 'idle', 'loading', 'error', 'quiz', 'results'
  const [error, setError] = useState('');
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState([]);
  const [isPdfJsLoaded, setIsPdfJsLoaded] = useState(false);

  // --- Icons ---
  const ICONS = {
    upload: "M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m.75 12l3 3m0 0l3-3m-3 3v-6m-1.5-9H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z",
    check: "M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    cross: "M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    retry: "M16.023 9.348h4.992v-.001a.75.75 0 01.727.727l.002.002V11.25a.75.75 0 01-.727.727l-.002.002h-4.992a2.25 2.25 0 01-2.248-2.248l.001-.002v-1.904a2.25 2.25 0 012.248-2.248l-.001-.002zM6.378 15.168A.75.75 0 016.75 16.5h1.02a.75.75 0 01.728.727l.002.002v1.02a.75.75 0 01-.728.727l-.002.002H6.75a2.25 2.25 0 01-2.248-2.248l.001-.002v-1.02a2.25 2.25 0 012.248-2.248l-.001-.002h1.02a.75.75 0 01.728.727l.002.002v1.02a.75.75 0 01-.728.727l-.002.002H6.75a.75.75 0 01-.728-.727l-.002-.002v-1.02a.75.75 0 01.378-.651zM11.25 16.5a.75.75 0 01.75-.75h1.5a.75.75 0 01.75.75v1.5a.75.75 0 01-.75.75h-1.5a.75.75 0 01-.75-.75v-1.5z",
    document: "M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m-1.125 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z",
  };

  // --- Effects ---

  // Load PDF.js script dynamically
  React.useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.11.338/pdf.min.js';
    script.onload = () => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.11.338/pdf.worker.min.js`;
      setIsPdfJsLoaded(true);
    };
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  // --- Logic and Handlers ---

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile && selectedFile.type === 'application/pdf') {
      setFile(selectedFile);
      setFileName(selectedFile.name);
      setError('');
    } else {
      setError('Please select a valid PDF file.');
      setFile(null);
      setFileName('');
    }
  };

  const resetState = () => {
    setFile(null);
    setFileName('');
    setQuizContent(null);
    setStatus('idle');
    setError('');
    setCurrentQuestionIndex(0);
    setUserAnswers([]);
  };

  // Function to call Gemini API using the official SDK
  const callGeminiAPI = async (text) => {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("API key is missing. Please check your .env file.");
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
      }
    });

    const systemPrompt = `You are an expert quiz creator. Your task is to create a multiple-choice quiz from the provided text.
    - Generate exactly 10 questions.
    - Each question must have 4 options.
    - One of the options must be the correct answer.
    - Ensure questions are relevant to the core concepts of the text.
    - Generate logical questions related to topics which are there.
    - Don't generate like what is assignment name and rubbish stuffs.
    - Return the response as a JSON object with the following structure:
    {
      "questions": [
        {
          "question": "Question text here",
          "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
          "correctAnswer": "The correct option text"
        }
      ]
    }`;

    const prompt = `${systemPrompt}\n\nCreate a quiz from this text: ${text}`;

    let attempt = 0;
    const maxAttempts = 5;

    while (attempt < maxAttempts) {
      try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const jsonText = response.text();

        if (!jsonText) {
          throw new Error("Received an empty response from the AI.");
        }

        // Clean the response in case there's any markdown formatting
        const cleanedJson = jsonText.replace(/```json\n?|\n?```/g, '').trim();

        const quizData = JSON.parse(cleanedJson);

        // Validate the quiz structure
        if (!quizData.questions || !Array.isArray(quizData.questions) || quizData.questions.length === 0) {
          throw new Error("Invalid quiz structure received.");
        }

        return quizData;
      } catch (error) {
        console.error(`Attempt ${attempt + 1} failed:`, error);
        attempt++;

        if (attempt >= maxAttempts) {
          throw new Error(`Failed to generate quiz after ${maxAttempts} attempts: ${error.message}`);
        }

        // Wait before retrying
        const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  };

  const handleSubmit = async () => {
    if (!file) {
      setError('Please upload a PDF file first.');
      return;
    }
    if (!isPdfJsLoaded) {
      setError('PDF processing library is not loaded yet. Please wait a moment.');
      return;
    }

    setStatus('loading');
    setError('');

    try {
      const reader = new FileReader();
      reader.readAsArrayBuffer(file);
      reader.onload = async (event) => {
        try {
          const pdfData = new Uint8Array(event.target.result);
          const pdf = await window.pdfjsLib.getDocument({ data: pdfData }).promise;
          let fullText = '';
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map(item => item.str).join(' ');
            fullText += pageText + '\n';
          }

          // Truncate text to avoid exceeding API limits (approx 15k characters is safe)
          const truncatedText = fullText.substring(0, 15000);

          const quizData = await callGeminiAPI(truncatedText);

          if (quizData && quizData.questions && quizData.questions.length > 0) {
            setQuizContent(quizData);
            setStatus('quiz');
          } else {
            throw new Error("Failed to generate a valid quiz. The AI response was empty or malformed.");
          }

        } catch (err) {
          console.error(err);
          setError(`An error occurred: ${err.message}. Please try a different PDF or try again later.`);
          setStatus('error');
        }
      };
    } catch (err) {
      console.error(err);
      setError(`An error occurred during file processing: ${err.message}`);
      setStatus('error');
    }
  };

  const handleAnswerSelect = (option) => {
    setUserAnswers([...userAnswers, option]);
    if (currentQuestionIndex < quizContent.questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    } else {
      setStatus('results');
    }
  };

  const score = useMemo(() => {
    if (!quizContent) return 0;
    return userAnswers.reduce((total, answer, index) => {
      return answer === quizContent.questions[index].correctAnswer ? total + 1 : total;
    }, 0);
  }, [userAnswers, quizContent]);

  // --- Render Functions ---

  const renderIdle = () => (
    <div className="w-full max-w-4xl text-center">
      <div className="flex flex-col items-center mb-12 sm:mb-16 lg:mb-20">
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white mb-3" style={{ fontFamily: 'Inter, sans-serif' }}>
          PDF to Quiz Generator
        </h1>
        <p className="text-base sm:text-lg lg:text-xl font-light italic text-gray-300" style={{ fontFamily: 'Inter, sans-serif' }}>
          Upload your PDF and get a quiz in seconds!
        </p>
      </div>

      <div className="relative w-full max-w-2xl mx-auto group mb-8">
        {/* Background shadow */}
        <div className="absolute top-2 left-2 w-full h-full rounded-2xl bg-[#0A2229]"></div>

        {/* Main card */}
        <div className="relative rounded-2xl p-8 w-full transition-transform duration-300 group-hover:-translate-y-2 group-hover:-translate-x-1"
          style={{ backgroundColor: '#1A3A4A' }}>

          <div className="space-y-6">
            <label htmlFor="file-upload" className="group cursor-pointer w-full flex flex-col items-center justify-center p-8 border-2 border-dashed border-[#22D3EE] rounded-2xl bg-[#0F2933] hover:bg-[#0A1F2B] transition-colors duration-300">
              <Icon path={ICONS.upload} className="w-16 h-16 text-[#22D3EE] group-hover:text-white transition-colors duration-300" />
              <p className="mt-4 text-gray-300" style={{ fontFamily: 'Inter, sans-serif' }}>
                {fileName ? 'Selected:' : 'Drag & drop or click to upload'}
                {fileName && <span className="font-semibold text-white ml-2">{fileName}</span>}
              </p>
              <input id="file-upload" type="file" accept="application/pdf" onChange={handleFileChange} className="hidden" />
            </label>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!file || !isPdfJsLoaded}
              className="w-full font-bold py-4 px-8 rounded-lg text-lg transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed transform hover:scale-105 shadow-lg disabled:shadow-none"
              style={{
                backgroundColor: '#22D3EE',
                color: '#0A1F2B',
                fontFamily: 'Inter, sans-serif'
              }}
            >
              {isPdfJsLoaded ? 'Generate Quiz' : 'Loading PDF Tools...'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderLoading = () => (
    <div className="text-center">
      <Spinner />
      <p className="text-xl text-gray-300 mt-6" style={{ fontFamily: 'Inter, sans-serif' }}>
        Generating your quiz... This may take a moment.
      </p>
    </div>
  );

  const renderError = () => (
    <div className="w-full max-w-2xl text-center">
      <div className="relative w-full max-w-lg mx-auto group">
        {/* Background shadow */}
        <div className="absolute top-2 left-2 w-full h-full rounded-2xl bg-[#0A2229]"></div>

        {/* Main card */}
        <div className="relative rounded-2xl p-8 w-full"
          style={{ backgroundColor: '#1A3A4A' }}>

          <Icon path={ICONS.cross} className="w-16 h-16 text-red-400 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-white mb-2" style={{ fontFamily: 'Inter, sans-serif' }}>
            Oops! Something went wrong.
          </h2>
          <p className="text-gray-300 mb-6" style={{ fontFamily: 'Inter, sans-serif' }}>
            {error}
          </p>
          <button
            onClick={resetState}
            className="font-bold py-3 px-8 rounded-lg text-lg transition-all duration-300 transform hover:scale-105 shadow-lg"
            style={{
              backgroundColor: '#22D3EE',
              color: '#0A1F2B',
              fontFamily: 'Inter, sans-serif'
            }}
          >
            Try Again
          </button>
        </div>
      </div>
    </div>
  );

  const renderQuiz = () => {
    if (!quizContent) return renderError();
    const question = quizContent.questions[currentQuestionIndex];
    return (
      <div className="w-full max-w-4xl">
        <div className="text-center mb-6">
          <p className="text-gray-300" style={{ fontFamily: 'Inter, sans-serif' }}>
            Question {currentQuestionIndex + 1} of {quizContent.questions.length}
          </p>
        </div>

        <div className="relative w-full max-w-3xl mx-auto group">
          {/* Background shadow */}
          <div className="absolute top-2 left-2 w-full h-full rounded-2xl bg-[#0A2229]"></div>

          {/* Main card */}
          <div className="relative rounded-2xl p-8 w-full"
            style={{ backgroundColor: '#1A3A4A' }}>

            <h2 className="text-2xl font-semibold text-white mb-8" style={{ fontFamily: 'Inter, sans-serif' }}>
              {question.question}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {question.options.map((option, i) => (
                <button
                  key={i}
                  onClick={() => handleAnswerSelect(option)}
                  className="w-full text-left p-4 rounded-lg transition-all duration-200 focus:outline-none transform hover:scale-105"
                  style={{
                    backgroundColor: '#0F2933',
                    color: '#E5E7EB'
                  }}
                  onMouseEnter={(e) => {
                    e.target.style.backgroundColor = '#22D3EE';
                    e.target.style.color = '#0A1F2B';
                  }}
                  onMouseLeave={(e) => {
                    e.target.style.backgroundColor = '#0F2933';
                    e.target.style.color = '#E5E7EB';
                  }}
                >
                  <span className="text-lg" style={{ fontFamily: 'Inter, sans-serif' }}>
                    {option}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderResults = () => (
    <div className="w-full max-w-4xl text-center">
      <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white mb-8" style={{ fontFamily: 'Inter, sans-serif' }}>
        Quiz Complete!
      </h2>

      <div className="relative w-full max-w-lg mx-auto group mb-8">
        {/* Background shadow */}
        <div className="absolute top-2 left-2 w-full h-full rounded-2xl bg-[#0A2229]"></div>

        {/* Main card */}
        <div className="relative rounded-2xl p-8 w-full"
          style={{ backgroundColor: '#1A3A4A' }}>

          <p className="text-xl text-gray-300 mb-2" style={{ fontFamily: 'Inter, sans-serif' }}>
            Your Score:
          </p>
          <p className="text-6xl font-bold text-[#22D3EE]" style={{ fontFamily: 'Inter, sans-serif' }}>
            {score} / {quizContent.questions.length}
          </p>
        </div>
      </div>

      <div className="space-y-4 mb-8">
        <h3 className="text-xl font-semibold text-white" style={{ fontFamily: 'Inter, sans-serif' }}>
          Review your answers:
        </h3>

        <div className="relative w-full max-w-3xl mx-auto group">
          {/* Background shadow */}
          <div className="absolute top-2 left-2 w-full h-full rounded-2xl bg-[#0A2229]"></div>

          {/* Main card */}
          <div className="relative rounded-2xl p-6 w-full max-h-60 overflow-y-auto space-y-4 text-left"
            style={{ backgroundColor: '#1A3A4A' }}>

            {quizContent.questions.map((q, i) => {
              const userAnswer = userAnswers[i];
              const isCorrect = userAnswer === q.correctAnswer;
              return (
                <div key={i} className="border-b border-gray-600 pb-2">
                  <p className="font-semibold text-white" style={{ fontFamily: 'Inter, sans-serif' }}>
                    {i + 1}. {q.question}
                  </p>
                  <p className={`flex items-center mt-1 ${isCorrect ? 'text-green-400' : 'text-red-400'}`}>
                    <Icon path={isCorrect ? ICONS.check : ICONS.cross} className="w-5 h-5 mr-2 flex-shrink-0" />
                    <span style={{ fontFamily: 'Inter, sans-serif' }}>Your answer: {userAnswer}</span>
                  </p>
                  {!isCorrect && (
                    <p className="text-sm text-gray-400 ml-7" style={{ fontFamily: 'Inter, sans-serif' }}>
                      Correct answer: {q.correctAnswer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex gap-4 justify-center flex-wrap">
        <button
          onClick={resetState}
          className="font-bold py-3 px-8 rounded-lg text-lg transition-all duration-300 transform hover:scale-105 shadow-lg flex items-center"
          style={{
            backgroundColor: '#22D3EE',
            color: '#0A1F2B',
            fontFamily: 'Inter, sans-serif'
          }}
        >
          <Icon path={ICONS.retry} className="w-5 h-5 mr-2" />
          Create Another Quiz
        </button>
        <button
          onClick={() => window.location.href = '/dashboard'}
          className="inline-block font-semibold py-3 px-6 rounded-lg shadow transition-all duration-200 hover:shadow-md transform hover:scale-105"
          style={{
            backgroundColor: '#1A3A4A',
            color: '#E5E7EB',
            fontFamily: 'Inter, sans-serif'
          }}
        >
          Dashboard
        </button>
      </div>
    </div>
  );

  // --- Main Render Switch ---

  const renderContent = () => {
    switch (status) {
      case 'idle': return renderIdle();
      case 'loading': return renderLoading();
      case 'error': return renderError();
      case 'quiz': return renderQuiz();
      case 'results': return renderResults();
      default: return renderIdle();
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#0A1F2B] flex items-center justify-center p-4" style={{ fontFamily: 'Inter, sans-serif' }}>
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center pt-16 sm:pt-20 lg:pt-24 pb-8">
          {renderContent()}
        </div>
      </div>
    </main>
  );
};

export default Pdfquiz;

