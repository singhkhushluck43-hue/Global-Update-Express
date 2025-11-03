import React, { useState, useCallback, useEffect } from 'react';
import { marked } from 'marked';
import { GlobeIcon, YoutubeIcon, UploadIcon, XCircleIcon, NewspaperIcon, ClipboardIcon, HistoryIcon, ShareIcon, TrashIcon } from './components/icons';
import { generateNewsReportStream } from './services/geminiService';

interface ImageFile {
  file: File;
  preview: string;
}

interface Report {
  id: string;
  headline: string;
  content: string;
  timestamp: number;
}

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = (error) => reject(error);
  });
  
const timeAgo = (timestamp: number): string => {
  const now = Date.now();
  const seconds = Math.floor((now - timestamp) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
};


export default function App() {
  const [topic, setTopic] = useState('');
  const [details, setDetails] = useState('');
  const [image, setImage] = useState<ImageFile | null>(null);
  const [activeReportContent, setActiveReportContent] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [history, setHistory] = useState<Report[]>([]);
  const [activeTab, setActiveTab] = useState<'report' | 'history'>('report');
  
  useEffect(() => {
    try {
      const storedHistory = localStorage.getItem('newsReportHistory');
      if (storedHistory) {
        setHistory(JSON.parse(storedHistory));
      }
    } catch (error) {
      console.error("Failed to load history from localStorage", error);
      // If parsing fails, clear the corrupted data
      localStorage.removeItem('newsReportHistory');
    }
  }, []);


  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 4 * 1024 * 1024) { // 4MB limit
        setError('Image size should be less than 4MB.');
        return;
      }
      setImage({
        file,
        preview: URL.createObjectURL(file),
      });
      setError(null);
    }
  };

  const removeImage = () => {
    if (image) {
      URL.revokeObjectURL(image.preview);
      setImage(null);
    }
  };

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setError('Please provide a topic for the news report.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setActiveReportContent('');
    setActiveTab('report');
    let accumulatedContent = '';

    try {
      let imagePart;
      if (image) {
        const base64Data = await fileToBase64(image.file);
        imagePart = {
          mimeType: image.file.type,
          data: base64Data,
        };
      }
      const stream = generateNewsReportStream(topic, details, imagePart);
      for await (const chunk of stream) {
        const text = chunk.text;
        accumulatedContent += text;
        setActiveReportContent((prev) => prev + text);
      }
      
      const headlineMatch = accumulatedContent.match(/^#\s*(.*)/m);
      const headline = headlineMatch ? headlineMatch[1] : topic;
      
      const newReport: Report = {
        id: new Date().toISOString() + Math.random(),
        headline,
        content: accumulatedContent,
        timestamp: Date.now(),
      };
      
      setHistory(prevHistory => {
          const updatedHistory = [newReport, ...prevHistory];
          localStorage.setItem('newsReportHistory', JSON.stringify(updatedHistory));
          return updatedHistory;
      });

    } catch (err: any) {
      console.error(err);
      setError(`Failed to generate report. ${err.message || 'Please try again.'}`);
    } finally {
      setIsLoading(false);
    }
  }, [topic, details, image]);
  
  const handleSelectHistoryItem = (report: Report) => {
    setActiveReportContent(report.content);
    setActiveTab('report');
  }
  
  const handleDeleteHistoryItem = (id: string) => {
    setHistory(prevHistory => {
        const updatedHistory = prevHistory.filter(item => item.id !== id);
        localStorage.setItem('newsReportHistory', JSON.stringify(updatedHistory));
        return updatedHistory;
    });
  };
  
  const handleClearHistory = () => {
      if(window.confirm("Are you sure you want to delete all reports? This action cannot be undone.")){
          setHistory([]);
          localStorage.removeItem('newsReportHistory');
      }
  }

  const handleCopy = () => {
    if (activeReportContent) {
      navigator.clipboard.writeText(activeReportContent);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };
  
  const handleShare = async () => {
    if (!activeReportContent) return;

    const headlineMatch = activeReportContent.match(/^#\s*(.*)/m);
    const headline = headlineMatch ? headlineMatch[1] : 'AI Generated News Report';
    
    // Create a simplified text version for sharing
    const textToShare = activeReportContent
        .replace(/^#\s*.*$/m, '') // Remove headline
        .replace(/^\*\*.*$\*/m, '') // Remove byline
        .replace(/^>\s*/gm, '') // Remove blockquote markers
        .replace(/---/g, '') // Remove dividers
        .replace(/##\s*/g, '') // Remove subheadings
        .trim();

    if (navigator.share) {
        try {
            await navigator.share({
                title: headline,
                text: `Read the latest report on "${headline}":\n\n${textToShare.substring(0, 200)}...`,
                url: window.location.href,
            });
        } catch (error) {
            console.error('Error sharing:', error);
        }
    } else {
        navigator.clipboard.writeText(activeReportContent);
        alert('Report content copied to clipboard. You can now paste it to share.');
    }
};

  const exampleTopics = [
    { name: 'AI Robotics', prompt: 'Latest advancements in AI robotics' },
    { name: 'Global Economy', prompt: 'Global economic outlook for the next quarter' },
    { name: 'Space Exploration', prompt: 'Recent breakthroughs in mars exploration missions' },
    { name: 'Climate Change', prompt: 'The impact of climate change on coastal cities' },
  ];

  const handleExampleClick = (prompt: string) => {
    setTopic(prompt);
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 font-sans">
      <div className="absolute inset-0 -z-10 h-full w-full bg-slate-900 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:14px_24px]"></div>
      
      <header className="py-4 px-4 sm:px-8 border-b border-slate-700/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-3">
            <GlobeIcon className="h-8 w-8 text-blue-400" />
            <h1 className="text-xl sm:text-2xl font-bold text-white">Global Update Express</h1>
          </div>
          <a
            href="https://www.youtube.com/@GlobalUpdateExpress-b2m"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors text-sm font-medium"
          >
            <YoutubeIcon className="h-5 w-5" />
            <span className="hidden sm:inline">Subscribe</span>
          </a>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
        <div className="text-center mb-12">
          <h2 className="text-4xl lg:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-teal-300">
            AI-Powered News Hub
          </h2>
          <p className="mt-4 text-lg text-slate-400 max-w-2xl mx-auto">
            Instantly stream professional news articles from any topic. Provide a headline, add details, and optionally upload an image to create your report.
          </p>
        </div>
        
        <div className="grid lg:grid-cols-2 gap-8">
          {/* Input Form */}
          <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-lg p-6 shadow-lg h-fit">
            <form onSubmit={handleSubmit}>
              <h3 className="text-2xl font-semibold mb-6 text-white">Create a News Report</h3>
              <div className="space-y-6">
                 <div>
                  <h4 className="text-sm font-medium text-slate-400 mb-3">Need inspiration? Try an example topic:</h4>
                  <div className="flex flex-wrap gap-2">
                    {exampleTopics.map((item) => (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => handleExampleClick(item.prompt)}
                        className="px-3 py-1 bg-slate-700 text-slate-300 rounded-full text-sm hover:bg-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="topic" className="block text-sm font-medium text-slate-300 mb-1">Topic / Headline</label>
                  <input
                    id="topic"
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g., 'Major Breakthrough in Renewable Energy'"
                    className="w-full bg-slate-900/80 border border-slate-600 rounded-md px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="details" className="block text-sm font-medium text-slate-300 mb-1">Additional Details (Optional)</label>
                  <textarea
                    id="details"
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    rows={4}
                    placeholder="Provide key points, context, or specific information to include..."
                    className="w-full bg-slate-900/80 border border-slate-600 rounded-md px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Relevant Image (Optional)</label>
                  {!image ? (
                    <label htmlFor="file-upload" className="relative cursor-pointer bg-slate-700 hover:bg-slate-600 rounded-lg border-2 border-dashed border-slate-500 flex flex-col justify-center items-center h-40 text-center p-4 transition-colors">
                      <UploadIcon className="h-8 w-8 text-slate-400 mb-2" />
                      <span className="text-blue-400 font-semibold">Upload a file</span>
                      <span className="text-xs text-slate-500 mt-1">PNG, JPG, WEBP up to 4MB</span>
                      <input id="file-upload" name="file-upload" type="file" className="sr-only" onChange={handleFileChange} accept="image/png, image/jpeg, image/webp" />
                    </label>
                  ) : (
                    <div className="relative group">
                      <img src={image.preview} alt="Preview" className="w-full h-40 object-cover rounded-lg" />
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <button type="button" onClick={removeImage} className="p-2 bg-red-600 rounded-full text-white hover:bg-red-700">
                          <XCircleIcon className="h-6 w-6" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-8">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full flex justify-center items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-md transition-colors"
                >
                  {isLoading ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Generating...
                    </>
                  ) : 'Generate Report'}
                </button>
              </div>
            </form>
          </div>

          {/* Output Display */}
          <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-lg shadow-lg flex flex-col">
            <div className="flex border-b border-slate-700">
                <button onClick={() => setActiveTab('report')} className={`flex items-center gap-2 font-medium py-3 px-4 text-sm transition-colors ${activeTab === 'report' ? 'text-white border-b-2 border-blue-500 bg-slate-700/50' : 'text-slate-400 hover:bg-slate-700/30'}`}>
                    <NewspaperIcon className="h-5 w-5" />
                    Current Report
                </button>
                <button onClick={() => setActiveTab('history')} className={`flex items-center gap-2 font-medium py-3 px-4 text-sm transition-colors ${activeTab === 'history' ? 'text-white border-b-2 border-blue-500 bg-slate-700/50' : 'text-slate-400 hover:bg-slate-700/30'}`}>
                    <HistoryIcon className="h-5 w-5" />
                    History ({history.length})
                </button>
            </div>
            
            {activeTab === 'report' && (
              <div className="flex flex-col flex-grow">
                <div className="flex justify-between items-center p-4 border-b border-slate-700">
                    <h3 className="text-xl font-semibold text-white">Generated Report</h3>
                    {activeReportContent && !isLoading && (
                    <div className="flex items-center gap-2">
                        <button
                        onClick={handleShare}
                        className="flex items-center gap-2 text-sm bg-slate-700 hover:bg-slate-600 text-slate-300 font-medium py-2 px-3 rounded-md transition-colors"
                        >
                            <ShareIcon className="h-4 w-4" />
                            Share
                        </button>
                        <button
                        onClick={handleCopy}
                        className="flex items-center gap-2 text-sm bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 text-slate-300 font-medium py-2 px-3 rounded-md transition-colors"
                        disabled={isCopied}
                        >
                        <ClipboardIcon className="h-4 w-4" />
                        {isCopied ? 'Copied!' : 'Copy'}
                        </button>
                    </div>
                    )}
                </div>
                <div className="flex-grow bg-slate-900/80 rounded-b-md p-4 overflow-y-auto min-h-[400px]">
                    {error && <div className="text-red-400 bg-red-900/50 p-3 rounded-md">{error}</div>}
                    
                    {isLoading && !activeReportContent && !error && (
                    <div className="flex flex-col items-center justify-center h-full text-slate-400">
                        <NewspaperIcon className="h-12 w-12 mb-4 animate-pulse text-blue-400" />
                        <p className="font-semibold text-lg">Generating your news report...</p>
                        <p className="text-sm">Please wait, our AI is writing.</p>
                    </div>
                    )}
                    
                    {!isLoading && !activeReportContent && !error && (
                    <div className="flex flex-col items-center justify-center h-full text-slate-500">
                        <NewspaperIcon className="h-12 w-12 mb-4" />
                        <p className="font-medium">Your generated report will appear here</p>
                        <p className="text-sm text-slate-600 mt-1">Enter a topic and click "Generate Report"</p>
                    </div>
                    )}

                    {activeReportContent && (
                    <div
                        className="prose prose-invert max-w-none prose-p:text-slate-300 prose-headings:text-white prose-strong:text-white"
                        dangerouslySetInnerHTML={{ __html: marked.parse(activeReportContent) }}
                    ></div>
                    )}
                </div>
              </div>
            )}
            
            {activeTab === 'history' && (
              <div className="flex flex-col flex-grow">
                <div className="flex justify-between items-center p-4 border-b border-slate-700">
                    <h3 className="text-xl font-semibold text-white">Report History</h3>
                    {history.length > 0 && (
                        <button onClick={handleClearHistory} className="flex items-center gap-2 text-sm text-red-400 hover:bg-red-500/10 font-medium py-2 px-3 rounded-md transition-colors">
                            <TrashIcon className="h-4 w-4" /> Clear All
                        </button>
                    )}
                </div>
                 <div className="flex-grow bg-slate-900/80 rounded-b-md overflow-y-auto min-h-[400px]">
                    {history.length > 0 ? (
                        <ul className="divide-y divide-slate-700">
                            {history.map((report) => (
                                <li key={report.id} className="p-4 group hover:bg-slate-800/50 transition-colors">
                                    <div className="flex justify-between items-start">
                                        <button onClick={() => handleSelectHistoryItem(report)} className="text-left flex-1 pr-4">
                                            <p className="font-semibold text-white truncate">{report.headline}</p>
                                            <p className="text-sm text-slate-400">{timeAgo(report.timestamp)}</p>
                                        </button>
                                        <button onClick={() => handleDeleteHistoryItem(report.id)} className="p-1 text-slate-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all">
                                            <TrashIcon className="h-5 w-5" />
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500 p-4 text-center">
                            <HistoryIcon className="h-12 w-12 mb-4" />
                            <p className="font-medium">No reports in history</p>
                            <p className="text-sm text-slate-600 mt-1">Generated reports will be saved here</p>
                        </div>
                    )}
                 </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="max-w-7xl mx-auto text-center py-6 px-4 text-slate-500 text-sm">
        <p>&copy; {new Date().getFullYear()} Global Update Express. Powered by AI.</p>
      </footer>
    </div>
  );
}