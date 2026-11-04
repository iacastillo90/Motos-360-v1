import React from 'react';
import { Review } from '../../../core/domain/models/Review';
import { Icon } from '../atoms/Icon';

export interface ReviewCardProps {
  review: Review;
}

export const ReviewCard: React.FC<ReviewCardProps> = ({ review }) => {
  return (
    <div className="relative p-6 bg-[#140B06] border border-white/10 hover:border-[#f05212]/50 rounded-sm transition-all duration-300 hover:shadow-[0_0_25px_rgba(240,82,18,0.18)] flex flex-col justify-between group">
      {/* Subtle top indicator */}
      <div className="absolute top-0 left-0 w-12 h-[2px] bg-[#f05212] group-hover:w-full transition-all duration-500" />

      <div>
        {/* Rating and Model */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <Icon
                key={i}
                name="star"
                size={14}
                className="text-[#ff6900] fill-[#ff6900]"
              />
            ))}
          </div>
          <span className="text-[11px] font-mono text-[#8a8aa3] uppercase">
            {review.date}
          </span>
        </div>

        {/* Motorcycle & Product Focus */}
        <div className="mb-3">
          <span className="text-xs font-mono text-[#ff6900] font-semibold block">
            {review.vehicleModel}
          </span>
          <span className="text-[11px] text-[#8a8aa3]">
            Instalado: {review.productMentioned}
          </span>
        </div>

        {/* Quote Content */}
        <p className="text-sm text-neutral-200 leading-relaxed italic mb-5">
          "{review.content}"
        </p>
      </div>

      {/* Outcome / Performance Delta Badge + Author */}
      <div>
        <div className="p-3 bg-[#1d1d22] border-l-2 border-[#f05212] mb-4">
          <span className="text-[10px] text-[#8a8aa3] uppercase tracking-wider block font-mono">
            Rendimiento Telemetría
          </span>
          <span className="text-xs font-semibold text-white font-mono">
            {review.performanceDelta}
          </span>
        </div>

        <div className="flex items-center gap-3 pt-3 border-t border-white/5">
          <div className="w-10 h-10 rounded-full bg-[#1d1d22] border border-[#f05212]/30 flex items-center justify-center text-sm font-bold font-racing text-[#ff6900]">
            {review.avatarInitials}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-white tracking-wide">
                {review.authorName}
              </span>
              {review.verifiedBuyer && (
                <Icon
                  name="shieldCheck"
                  size={14}
                  className="text-[#f05212]"
                />
              )}
            </div>
            <span className="text-xs text-[#8a8aa3] block">
              {review.role} · {review.teamOrWorkshop}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
