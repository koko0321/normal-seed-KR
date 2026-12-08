import React from "react";
import { EVENT_GACHAS, FEATURED_EVENT_KEYS } from "./utils/eventData";
import { eventKo } from "./utils/i18n";

// The <option>s of an event menu: featured events first, the rest in their
// own group below
export const EventGachaOptions = () => {
  const featured = EVENT_GACHAS.filter(({ key }) =>
    FEATURED_EVENT_KEYS.includes(key)
  );
  const others = EVENT_GACHAS.filter(
    ({ key }) => !FEATURED_EVENT_KEYS.includes(key)
  );
  return (
    <>
      <optgroup label="주요 이벤트">
        {featured.map(({ key, name }) => (
          <option key={key} value={key}>
            {eventKo(name)}
          </option>
        ))}
      </optgroup>
      <optgroup label="그 외 이벤트">
        {others.map(({ key, name }) => (
          <option key={key} value={key}>
            {eventKo(name)}
          </option>
        ))}
      </optgroup>
    </>
  );
};
