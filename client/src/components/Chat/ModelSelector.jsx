import { useChat } from '../../context/ChatContext';

export default function ModelSelector() {
  const {
    providers,
    selectedProvider,
    setSelectedProvider,
    selectedModel,
    setSelectedModel,
  } = useChat();

  const currentValue = `${selectedProvider}::${selectedModel}`;

  const handleChange = (e) => {
    const [providerId, modelId] = e.target.value.split('::');
    setSelectedProvider(providerId);
    setSelectedModel(modelId);
  };

  if (providers.length === 0) {
    return (
      <select className="select-control" style={{ width: 'auto', minWidth: 180 }} value={currentValue} onChange={handleChange}>
        <option value="openai::gpt-4o-mini">ChatGPT • GPT-4o Mini</option>
        <option value="gemini::gemini-3.5-flash-lite">Gemini • Gemini 3.5 Flash Lite</option>
        <option value="deepseek::deepseek-chat">DeepSeek • DeepSeek Chat</option>
      </select>
    );
  }

  return (
    <select
      className="select-control"
      style={{ width: 'auto', minWidth: 205, fontWeight: 500 }}
      value={currentValue}
      onChange={handleChange}
      aria-label="Select AI Model"
    >
      {providers.map((provider) => (
        <optgroup
          key={provider.id}
          label={`${provider.name}${!provider.configured ? ' (No API Key)' : !provider.enabledByUser ? ' (Disabled)' : ''}`}
        >
          {provider.models.map((m) => (
            <option key={`${provider.id}::${m.id}`} value={`${provider.id}::${m.id}`}>
              {provider.shortName} • {m.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
