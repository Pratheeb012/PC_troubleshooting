// Use a placeholder for the API key in the code, which will be populated at runtime.
const apiKey = "AIzaSyDYYWUiY5FQCS-LiNnpzMnfozV2EyYSCIg"; // Handled by environment
const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;
         

// --- GLOBAL STATE (Humanized Variable Names) ---
let troubleshootingGuide = null;
let currentStepNumber = 0;
let activeDeviceMode = 'PC'; // 'PC' or 'Mobile'
let activePlatformOS = 'Windows'; // 'Windows', 'macOS', 'Linux', 'Android', 'iOS'

// --- UTILITY: File to Base64 Conversion ---
function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            resolve(reader.result.split(',')[1]);
        };
        reader.onerror = error => reject(error);
        reader.readAsDataURL(file);
    });
}

// --- UTILITY: Exponential Backoff Retry Function ---
async function fetchWithRetry(url, options, maxRetries = 5) {
    for (let i = 0; i < maxRetries; i++) {
        try {
            const response = await fetch(url, options);
            if (response.status !== 429 && response.ok) {
                return response;
            }
            if (response.status === 429 && i < maxRetries - 1) {
                const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }
            throw new Error(`API request failed with status ${response.status}`);
        } catch (error) {
            if (i === maxRetries - 1) throw error;
            const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
}


// --- DEVICE MODE AND PLATFORM LOGIC ---
function setActivePlatform(platform) {
    if (activePlatformOS === platform) return;
    activePlatformOS = platform;
    displayPlatformOptions(); // Re-render to update active state
    document.getElementById('app-status-message').textContent = `Platform set to ${activePlatformOS}.`;
}

function displayPlatformOptions() {
    const platformContainer = document.getElementById('platform-options-container');
    platformContainer.innerHTML = '';
    
    let platforms = [];
    let icons = {};
    let defaultPlatform = '';

    if (activeDeviceMode === 'PC') {
        platforms = ['Windows', 'macOS', 'Linux']; 
        icons = { 'Windows': 'fab fa-windows', 'macOS': 'fab fa-apple', 'Linux': 'fab fa-linux' }; 
        defaultPlatform = 'Windows';
    } else if (activeDeviceMode === 'Mobile') {
        platforms = ['Android', 'iOS'];
        icons = { 'Android': 'fab fa-android', 'iOS': 'fab fa-apple' }; 
        defaultPlatform = 'Android';
    }

    // Ensure activePlatformOS is valid for the new mode, otherwise reset it
    if (!platforms.includes(activePlatformOS)) {
        activePlatformOS = defaultPlatform;
    }

    platforms.forEach(platform => {
        const button = document.createElement('button');
        button.className = 'platform-select-button';
        button.innerHTML = `<i class="${icons[platform]}"></i> ${platform}`;
        
        if (platform === activePlatformOS) {
            button.classList.add('is-active-platform');
        }

        button.addEventListener('click', () => setActivePlatform(platform));
        platformContainer.appendChild(button);
    });
}

function updateModeButtonLabel() {
    const modeToggleButton = document.getElementById('device-mode-toggle');
    const icon = modeToggleButton.querySelector('i') || document.createElement('i');
    
    if (activeDeviceMode === 'PC') {
        icon.className = 'fas fa-desktop';
        modeToggleButton.textContent = ' Mode: PC';
        modeToggleButton.prepend(icon);
        modeToggleButton.classList.remove('mobile-mode');
    } else {
        icon.className = 'fas fa-mobile-alt';
        modeToggleButton.textContent = ' Mode: Mobile';
        modeToggleButton.prepend(icon);
        modeToggleButton.classList.add('mobile-mode');
    }
}

function switchDeviceMode() {
    activeDeviceMode = (activeDeviceMode === 'PC') ? 'Mobile' : 'PC';
    updateModeButtonLabel();
    
    // Re-render platform buttons based on new mode, which also resets activePlatformOS
    displayPlatformOptions();
    
    const statusMessage = document.getElementById('app-status-message');
    statusMessage.textContent = `Mode changed to ${activeDeviceMode}. Platform set to ${activePlatformOS}.`;
    document.getElementById('solution-display-area').innerHTML = '';
}

// --- CORE DIAGNOSIS LOGIC ---
async function startDiagnosis(query) {
    const statusMessage = document.getElementById('app-status-message');
    const analyzeButton = document.getElementById('analyze-button');
    const solutionArea = document.getElementById('solution-display-area');
    const fileUploadInput = document.getElementById('file-upload-input');
    const file = fileUploadInput.files[0];
    
    analyzeButton.disabled = true;
    statusMessage.textContent = `Diagnosing Problem for ${activePlatformOS} with AI Core...`;
    solutionArea.innerHTML = '';
    
    let base64Image = null;
    let mimeType = null;

    try {
        if (file) {
            statusMessage.textContent = 'Processing image and diagnosing...';
            base64Image = await fileToBase64(file);
            mimeType = file.type;
        }

        const solution = await fetchAiTroubleshootingGuide(query, base64Image, mimeType);
        if (solution) {
            renderSolutionWizard(solution);
            statusMessage.textContent = 'Diagnosis Complete. Follow the steps below.';
        } else {
            statusMessage.textContent = 'AI could not determine a specific solution. Please try rephrasing or check the console for errors.';
        }
    } catch (error) {
        console.error("Error during submission:", error);
        statusMessage.textContent = 'Error: AI Core connection failed. Check console for details.';
    } finally {
        analyzeButton.disabled = false;
    }
}

async function fetchAiTroubleshootingGuide(userQuery, base64Image, mimeType) {
    // Use gemini-2.5-flash-preview-05-20 for multimodal capabilities
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;
    
    const contentsParts = [];

    // 1. Add Text Prompt
    if (userQuery.trim() !== "") {
        contentsParts.push({ text: `User Description: ${userQuery}.` });
    } 
    
    // 2. Add Image Data if present
    if (base64Image && mimeType) {
        contentsParts.push({ 
            inlineData: {
                mimeType: mimeType,
                data: base64Image
            }
        });
        // Add a text instruction for image analysis if the text query was empty
        if (userQuery.trim() === "") {
            contentsParts.push({ text: "Analyze the attached screenshot which shows a computer or mobile problem, and provide a detailed solution." });
        }
    }
    
    // System prompt now includes the device mode and the specific platform
    const systemPrompt = `
        You are an expert PC troubleshooter named System Core AI. Your goal is to provide simple, actionable, step-by-step guidance for a beginner based on the user's description and/or attached image.
        
        The target operating environment is set to: **${activeDeviceMode}** running **${activePlatformOS}**. Tailor the solution steps (e.g., using specific settings names, control panels, or application menus) to this exact environment.
        
        RULES:
        1. You must return a single JSON object.
        2. The 'detailedSteps' array must contain a comprehensive sequence of steps (between 3 and 6 steps) needed to solve the problem.
        3. The 'content' in each step must be a simple, one-sentence instruction.
        4. For the 'icon', choose from: fa-folder-open, fa-power-off, fa-wifi, fa-triangle-exclamation, fa-gauge-high, fa-bug, fa-trash-can.
        5. Do not include any text outside the JSON structure.
    `;

    const payload = {
        contents: [{ role: "user", parts: contentsParts }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: { 
            responseMimeType: "application/json",
            responseSchema: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING", description: "A short, clear title for the solution (e.g., 'Fix Slow Performance')." },
                    icon: { type: "STRING", description: "A single Font Awesome icon class name (e.g., 'fa-gauge-high')." },
                    description: { type: "STRING", description: "A brief, one-sentence description of the solution." },
                    cause: { type: "STRING", description: "A simple, one-sentence explanation of the most likely cause." },
                    detailedSteps: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                icon: { type: "STRING", description: "A Font Awesome icon class for this step." },
                                title: { type: "STRING", description: "A short title for this step." },
                                content: { type: "STRING", description: "A simple, one-sentence instruction for the user." },
                                code: { type: "STRING", description: "Optional: A one-line command if necessary, otherwise omit this field." }
                            },
                            required: ["icon", "title", "content"]
                        }
                    }
                },
                required: ["title", "icon", "description", "cause", "detailedSteps"]
            }
        }
    };

    const response = await fetchWithRetry(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    
    const result = await response.json();
    const jsonText = result.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!jsonText) {
         console.error("Invalid API response structure or no text content:", result);
         return null;
    }
    
    try {
        const parsedJson = JSON.parse(jsonText);
        return parsedJson;
    } catch (e) {
        console.error("Failed to parse JSON from API response:", jsonText);
        return null;
    }
}

// --- IN-LINE SOLUTION WIZARD LOGIC ---

function renderSolutionWizard(solution) {
    troubleshootingGuide = solution;
    currentStepNumber = 0;

    const solutionArea = document.getElementById('solution-display-area');
    solutionArea.innerHTML = '';
    
    // Create the main container for the in-line solution
    const container = document.createElement('div');
    container.className = 'solution-wizard-card'; 
    container.innerHTML = `
        <div class="solution-card-header">
            <div class="icon"><i class="fas ${solution.icon || 'fa-cogs'}"></i></div>
            <h2>${solution.title}</h2>
            <p class="description">${solution.description}</p>
            <small style="color: var(--color-text-subtle); display: block; margin-top: 5px; font-weight: bold;">Cause: ${solution.cause}</small>
        </div>
        <div id="step-detail-content" class="step-detail-area">
            <!-- Step content will be dynamically inserted here -->
        </div>
        <div class="step-navigation-controls">
            <div id="step-progress-dots" class="step-progress-dots">
                <!-- Step dots will be here -->
            </div>
            <div class="step-control-buttons">
                <button class="navigation-button" id="previous-step-button">Previous</button>
                <button class="navigation-button primary" id="next-step-button">Next Step</button>
            </div>
        </div>
    `;
    
    solutionArea.appendChild(container);
    
    // Re-attach listeners to the newly created buttons
    document.getElementById('previous-step-button').addEventListener('click', () => moveStep(-1));
    document.getElementById('next-step-button').addEventListener('click', () => moveStep(1));

    updateStepContent();
}

function moveStep(direction) {
    const newIndex = currentStepNumber + direction;
    
    if (direction === 1 && newIndex === troubleshootingGuide.detailedSteps.length) {
        // Handle "Finish" state: clear results area
        document.getElementById('solution-display-area').innerHTML = '';
        document.getElementById('app-status-message').textContent = 'Troubleshooting completed. Run a new diagnosis or select a new mode.';
    } else if (newIndex >= 0 && newIndex < troubleshootingGuide.detailedSteps.length) {
        currentStepNumber = newIndex;
        updateStepContent();
    }
}

function updateStepContent() {
    if (!troubleshootingGuide || !troubleshootingGuide.detailedSteps || troubleshootingGuide.detailedSteps.length === 0) return;

    const step = troubleshootingGuide.detailedSteps[currentStepNumber];
    const contentArea = document.getElementById('step-detail-content');
    const previousButton = document.getElementById('previous-step-button');
    const nextButton = document.getElementById('next-step-button');
    
    // Render step details
    contentArea.innerHTML = `
        <i class="fas ${step.icon}" style="font-size: 2rem; color: var(--color-blue-accent);"></i>
        <h3>Step ${currentStepNumber + 1}: ${step.title}</h3>
        <p>${step.content}</p>
        ${step.code ? `<div class="code-block">${step.code}</div>` : ''}
    `;
    
    // Update navigation buttons
    previousButton.disabled = currentStepNumber === 0;
    
    if (currentStepNumber === troubleshootingGuide.detailedSteps.length - 1) {
        nextButton.textContent = 'Finish';
        nextButton.classList.remove('primary');
    } else {
        nextButton.textContent = 'Next Step';
        nextButton.classList.add('primary');
    }

    updateProgressDots();
}

function updateProgressDots() {
     const indicatorContainer = document.getElementById('step-progress-dots');
     if (!indicatorContainer) return;
     
     indicatorContainer.innerHTML = '';
     
     troubleshootingGuide.detailedSteps.forEach((_, index) => {
        const dot = document.createElement('span');
        dot.className = 'progress-dot';
        dot.classList.toggle('is-active', index === currentStepNumber);
        dot.addEventListener('click', () => {
            currentStepNumber = index;
            updateStepContent();
        });
        indicatorContainer.appendChild(dot);
     });
}

// --- UI & EVENT LISTENERS ---
document.addEventListener('DOMContentLoaded', () => {
    const queryInput = document.getElementById('user-query-input');
    const analyzeButton = document.getElementById('analyze-button');
    const fileUploadInput = document.getElementById('file-upload-input');
    const previewBox = document.getElementById('screenshot-preview-box');
    const previewImage = document.getElementById('screenshot-preview-image');
    const fileNameDisplay = document.getElementById('preview-file-name');
    const modeToggleButton = document.getElementById('device-mode-toggle');
    
    modeToggleButton.addEventListener('click', switchDeviceMode);

    // Initial setup calls
    updateModeButtonLabel();
    displayPlatformOptions(); 


    const triggerSubmission = () => {
        const query = queryInput.value.trim();
        const file = fileUploadInput.files[0];
        if ((query === '' && !file) || analyzeButton.disabled) {
            document.getElementById('app-status-message').textContent = 'Please describe the problem or attach a screenshot.';
            return;
        }
        startDiagnosis(query);
    };

    queryInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') triggerSubmission();
    });
    analyzeButton.addEventListener('click', triggerSubmission);

    // Listener for image selection and preview
    fileUploadInput.addEventListener('change', () => {
        const file = fileUploadInput.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                previewImage.src = e.target.result;
                previewBox.style.display = 'flex'; 
                fileNameDisplay.textContent = file.name;
            };
            reader.readAsDataURL(file);
        } else {
            previewImage.src = '';
            previewBox.style.display = 'none';
            fileNameDisplay.textContent = '';
        }
    });
});
