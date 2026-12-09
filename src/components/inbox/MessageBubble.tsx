import { Message } from "@/types/chat";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bot, User, Image as ImageIcon, FileText, Download, CheckCheck, MoreVertical, Trash2, Pencil } from "lucide-react";
import { formatWhatsAppText } from "@/lib/whatsappFormatter";
import { useState } from "react";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";

interface MessageBubbleProps {
  message: Message;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const time = format(message.timestamp, "HH:mm", { locale: ptBR });
  const [imageError, setImageError] = useState(false);
  const [showActions, setShowActions] = useState(false);

  // System message (centered)
  if (message.sender === "system") {
    return (
      <div className="flex justify-center my-4">
        <span className="text-xs text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/50 px-3 py-1 rounded-full font-mono">
          {message.content}
        </span>
      </div>
    );
  }

  const isCustomer = message.sender === "customer";
  const isAI = message.sender === "ai";
  const isAgent = message.sender === "agent";
  const isOutbound = isAI || isAgent;

  // Renderiza mídia se existir
  const renderMedia = () => {
    if (!message.mediaUrl || !message.mediaType) return null;

    if (message.mediaType === 'image' && !imageError) {
      return (
        <div className="mb-2 w-[240px] sm:w-[280px]">
          <AspectRatio ratio={4 / 3} className="bg-slate-100 dark:bg-slate-800 rounded-md overflow-hidden border border-slate-200/50 dark:border-slate-700/50">
            <img
              src={message.mediaUrl}
              alt="Imagem anexa"
              className="object-cover w-full h-full cursor-pointer hover:opacity-90 transition-opacity"
              onClick={() => window.open(message.mediaUrl, '_blank')}
              onError={() => setImageError(true)}
            />
          </AspectRatio>
        </div>
      );
    }

    if (message.mediaType === 'image' && imageError) {
      return (
        <div className="mb-2 flex items-center gap-2 text-slate-500 bg-slate-50 dark:bg-slate-800/50 p-2 rounded-md border border-slate-200/50 dark:border-slate-700/50">
          <ImageIcon className="h-4 w-4" />
          <a
            href={message.mediaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm hover:underline"
          >
            Ver imagem
          </a>
        </div>
      );
    }

    if (message.mediaType === 'audio') {
      return (
        <div className="mb-2">
          <audio controls controlsList="nodownload" className="h-10 w-[240px] sm:w-[260px] opacity-90 hover:opacity-100 transition-opacity">
            <source src={message.mediaUrl} />
            Seu navegador não suporta áudio.
          </audio>
        </div>
      );
    }

    if (message.mediaType === 'video') {
      return (
        <div className="mb-2 w-[240px] sm:w-[280px]">
          <AspectRatio ratio={16 / 9} className="bg-slate-100 dark:bg-slate-800 rounded-md overflow-hidden border border-slate-200/50 dark:border-slate-700/50">
            <video
              controls
              className="w-full h-full object-cover"
            >
              <source src={message.mediaUrl} />
              Seu navegador não suporta vídeo.
            </video>
          </AspectRatio>
        </div>
      );
    }

    if (message.mediaType === 'document') {
      return (
        <div className="mb-2">
          <a
            href={message.mediaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-md border border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors group max-w-[280px]"
          >
            <div className="h-8 w-8 bg-primary/10 rounded-md flex items-center justify-center flex-shrink-0">
               <FileText className="h-4 w-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate text-slate-800 dark:text-slate-200">Documento Anexo</p>
              <p className="text-[10px] text-slate-400 font-mono">Clique para baixar</p>
            </div>
            <Download className="h-4 w-4 text-slate-400 group-hover:text-primary transition-colors flex-shrink-0" />
          </a>
        </div>
      );
    }

    return null;
  };

  // 3.2 — Read receipt checks (WhatsApp-style)
  const renderReadReceipt = () => {
    if (!isOutbound) return null;

    const isRead = !!message.readAt;
    return (
      <CheckCheck
        className={cn(
          "h-3.5 w-3.5 inline-block ml-1",
          isRead
            ? "text-sky-400"
            : "text-slate-400 dark:text-slate-500"
        )}
      />
    );
  };

  // 3.3 — Action menu for agent messages (disabled items, V2 prep)
  const renderActionMenu = () => {
    if (!isAgent) return null;

    return (
      <div
        className={cn(
          "absolute -left-8 top-1 transition-opacity duration-150",
          showActions ? "opacity-100" : "opacity-0"
        )}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-slate-200/80 dark:hover:bg-slate-700/80 transition-colors">
              <MoreVertical className="h-3.5 w-3.5 text-slate-400" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[180px]">
            <DropdownMenuItem disabled className="gap-2 text-slate-400 cursor-not-allowed">
              <Pencil className="h-3.5 w-3.5" />
              Editar Mensagem
              <Badge variant="secondary" className="ml-auto text-[9px] px-1 py-0">V2</Badge>
            </DropdownMenuItem>
            <DropdownMenuItem disabled className="gap-2 text-slate-400 cursor-not-allowed">
              <Trash2 className="h-3.5 w-3.5" />
              Apagar Mensagem
              <Badge variant="secondary" className="ml-auto text-[9px] px-1 py-0">V2</Badge>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  return (
    <div
      className={cn(
        "flex gap-2 mb-3 group",
        isCustomer ? "justify-start" : "justify-end"
      )}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      {/* Customer avatar on left */}
      {isCustomer && (
        <div className="flex-shrink-0 w-7 h-7 rounded-full bg-slate-100 dark:bg-zinc-900 ring-1 ring-slate-200 dark:ring-white/5 flex items-center justify-center">
          <User className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        </div>
      )}

      {/* Bubble wrapper — max-w HERE so it's % of the flex row */}
      <div className="relative max-w-[72%]">
        {/* 3.3 — Action menu */}
        {renderActionMenu()}

        {/* Bubble */}
        <div
          className={cn(
            "px-3.5 py-2.5 shadow-sm",
            isCustomer && "bg-white dark:bg-zinc-900/60 border border-slate-200/80 dark:border-[hsl(28_100%_50%/0.08)] text-slate-800 dark:text-slate-100 rounded-md rounded-tl-sm",
            isAI && "bg-[hsl(28_100%_50%/0.06)] dark:bg-[hsl(28_100%_50%/0.10)] text-slate-800 dark:text-slate-100 rounded-md rounded-tr-sm",
            isAgent && "bg-[hsl(28_80%_50%/0.06)] dark:bg-[hsl(28_80%_50%/0.08)] text-slate-800 dark:text-slate-100 rounded-md rounded-tr-sm"
          )}
          style={
            isOutbound
              ? { border: '1px solid transparent', borderImage: 'linear-gradient(135deg, hsla(14,100%,56%,0.28), hsla(48,91%,53%,0.16), hsla(14,100%,56%,0.28)) 1' }
              : undefined
          }
        >
          {/* Agent name — shows actual sender */}
          {isAgent && (
            <p className="text-xs font-medium mb-1 text-orange-600/80 dark:text-orange-400/80">
              {message.senderName || 'Rev Copilot'}
            </p>
          )}

          {/* AI label */}
          {isAI && (
            <p className="text-[10px] font-mono mb-1 uppercase tracking-wider text-orange-500/60 dark:text-orange-400/50">
              {message.senderName || 'Rev Copilot'}
            </p>
          )}

          {/* Media content */}
          {renderMedia()}

          {/* Message content with WhatsApp formatting */}
          {message.content && (
            <div className="text-sm whitespace-pre-wrap break-words leading-relaxed">
              {formatWhatsAppText(message.content)}
            </div>
          )}

          {/* 3.1 Timestamp + 3.2 Read Receipt */}
          <p
            className={cn(
              "text-[10px] mt-1.5 text-right font-mono flex items-center justify-end gap-0.5",
              isCustomer && "text-slate-400 dark:text-slate-500",
              isAI && "text-slate-400 dark:text-slate-500",
              isAgent && "text-slate-500 dark:text-slate-400"
            )}
          >
            {time}
            {renderReadReceipt()}
          </p>
        </div>
      </div>

      {/* AI/Agent icon on right */}
      {!isCustomer && (
        <div
          className={cn(
            "flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center",
            isAI && "bg-slate-100 dark:bg-zinc-900 ring-1 ring-orange-500/30",
            isAgent && "bg-slate-200 dark:bg-slate-800 ring-1 ring-white/10"
          )}
        >
          {isAI ? (
            <Bot className="h-3.5 w-3.5 text-orange-500 dark:text-orange-400/90" />
          ) : (
            <User className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
          )}
        </div>
      )}
    </div>
  );
}
