import styled from "@emotion/styled";
import { Typography } from "@mui/material";
import React, { useState } from "react";
import { BannerData } from "./utils/bannerData";
import { generateWorkerInitializationMessage } from "./utils/seedFinder";
import { unitKo } from "./utils/i18n";
import { WorkerMessage } from "./FinderPage";
import FinderResultsRare from "./FinderResultsRare";
const ChipList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 36px;
  padding: 6px 8px;
  border: 1px solid #bbb;
  border-radius: 6px;
  background: #fff;
  align-items: center;
  max-width: 560px;
  margin-bottom: 8px;
`;

const RollChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid #888;
  border-radius: 14px;
  background: #f0f4ff;
  font-size: 0.85rem;
  button {
    border: none;
    background: none;
    cursor: pointer;
    padding: 0 2px;
    font-weight: bold;
    color: #555;
  }
`;

const UnitBox = styled.div`
  border: 1px solid #ccc;
  border-radius: 6px;
  padding: 10px 12px;
  margin-bottom: 10px;
  max-width: 560px;
  background: #fafafa;
`;

const UnitGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 4px;
  margin-bottom: 8px;
`;

const UnitButton = styled.button`
  text-align: left;
  padding: 6px 10px;
  border: 1px solid #bbb;
  border-radius: 4px;
  background: #fff;
  cursor: pointer;
  &:hover {
    background: #eef4ff;
  }
  &:disabled {
    color: #aaa;
    cursor: default;
  }
`;

// Most pulls the finder takes
const MAX_ROLLS = 10;

const RARITY_LABELS: Record<string, string> = {
  Rare: "레어",
  Super: "슈퍼레어",
  Uber: "울트라슈퍼레어",
  Legendary: "레전드레어",
};

// Rarity name of each pool of the parsed banner, for the unit buttons
type ParsedBannerData = BannerData & { rarityNames: string[] };

const GodfatExampleImage = require("./images/godfat.png");

const parseBannerData = (bannerData: string): ParsedBannerData => {
  // Some browsers don't copy over the newlines for some reason
  const lineSeparatedBannerData = bannerData
    .replace("Rare: ", "\nRare: ")
    .replace("Super: ", "\nSuper: ")
    .replace("Uber: ", "\nUber: ")
    .replace("Legendary: ", "\nLegendary: ");
  const splitBannerData = lineSeparatedBannerData
    .split("\n")
    .map((line) => line.trim());
  const relevantBannerData = splitBannerData.filter(
    (line) =>
      line.startsWith("Rare:") ||
      line.startsWith("Super:") ||
      line.startsWith("Uber:") ||
      line.startsWith("Legendary:")
  );

  const lineRegex =
    /^(?<rarity>[a-zA-Z]*): (?<rate>.*)% \(\d* cats\)(?<cats>.*)?$/;
  const relevantBannerDataParsed = relevantBannerData.map((line) => {
    const result = lineRegex.exec(line);
    return result?.groups as { rarity: string; rate: string; cats: string };
  });
  const poolsWithCats = relevantBannerDataParsed.filter(({ cats }) =>
    Boolean(cats)
  );
  const bannerDataPoolsElements = poolsWithCats
    .map(({ rarity, rate, cats }) => {
      // Turn rate into the number of slots in 10000
      const raritySlots = Math.round(parseFloat(rate) * 100);
      // Parse units
      const parsedUnits = cats
        .trim()
        .slice(1)
        .split(/, \d+/)
        .map((unit) => unit.trim());
      return {
        rate: raritySlots,
        units: parsedUnits,
        reroll: rarity === "Rare",
      };
    });

  // Create cumsum
  const rateCumSum = bannerDataPoolsElements
    .map((pool) => pool.rate)
    .map((rate, index, rates) =>
      rates.slice(0, index + 1).reduce((a, b) => a + b, 0)
    );

  return {
    name: "Custom",
    shortName: "c",
    rateCumSum,
    pools: bannerDataPoolsElements,
    rarityNames: poolsWithCats.map(({ rarity }) => rarity),
  };
};

const RarePage = () => {
  const [dataToParse, setDataToParse] = useState<string>("");
  const [bannerData, setBannerData] = useState<ParsedBannerData | null>(null);
  const hasBannerData = bannerData !== null;

  const [guaranteed, setGuaranteed] = useState<boolean>(false);
  const [userRolls, setUserRolls] = useState<string[]>([]);
  const [searchFilter, setSearchFilter] = useState<string>("");
  const addRoll = (unit: string) =>
    setUserRolls((prevRolls) =>
      prevRolls.length < MAX_ROLLS ? [...prevRolls, unit] : prevRolls
    );
  const removeRollAt = (index: number) =>
    setUserRolls((prevRolls) => prevRolls.filter((_, i) => i !== index));

  const query = searchFilter.trim().toLowerCase();
  const matchesSearch = (unit: string) =>
    !query ||
    unitKo(unit).toLowerCase().includes(query) ||
    unit.toLowerCase().includes(query);

  const [progresses, setProgresses] = useState<number[]>([]);
  const setWorkerProgress = (worker: number, progress: number) => {
    setProgresses((prevProgresses) => [
      ...prevProgresses.slice(0, worker),
      progress,
      ...prevProgresses.slice(worker + 1),
    ]);
  };
  const [seedsFound, setSeedsFound] = useState<number[]>([]);
  const isSearching = progresses.length > 0 && progresses.some((p) => p < 100);
  const startedAndFinishedSearching = progresses.length > 0 && !isSearching;

  const onClick = () => {
    const partialInitialMessage = generateWorkerInitializationMessage({
      banner: bannerData!,
      rolls: userRolls,
    });

    if (window.Worker) {
      const chunkSize = 100_000_000;
      const startingSeed = 1;
      const endingSeedPlusOne = 2 ** 32;
      const chunks = [];
      for (let start = 0; start <= endingSeedPlusOne; start += chunkSize) {
        chunks.push([
          Math.max(startingSeed, start),
          Math.min(endingSeedPlusOne, start + chunkSize),
        ]);
      }

      const workers = [];
      setProgresses(chunks.map(() => 0));
      setSeedsFound([]);
      for (const [workerNumber, [startSeed, endSeed]] of chunks.entries()) {
        const initialMessage = {
          ...partialInitialMessage,
          workerNumber,
          startSeed,
          endSeed,
        };
        const worker = new Worker(
          new URL("./seedFinderWorker.js", import.meta.url)
        );
        worker.onmessage = (event: { data: WorkerMessage }) => {
          const messageType = event.data.type;
          if (messageType === "progress") {
            setWorkerProgress(workerNumber, event.data.percentageSearched!);
          } else if (messageType === "seedFound") {
            setSeedsFound((prevSeedsFound) => [
              ...prevSeedsFound,
              event.data.seed!,
            ]);
          }
        };
        worker.postMessage(initialMessage);
        workers.push(worker);
      }
    } else {
      alert("죄송합니다. 이 브라우저는 웹 워커를 지원하지 않습니다.");
    }
  };

  return (
    <>
      <Typography variant="h4">
        레어뽑기 시드 추적기 <a href="#credits">[크레딧]</a>
      </Typography>
      <Typography variant="h6">먼저 읽어주세요</Typography>
      <Typography variant="h5">
        이 도구를 사용하는 데 시드는 필요 없습니다.
        <br />
        이 도구는 시드를 찾기 위한 도구입니다.
      </Typography>
      <Typography variant="h6">배경</Typography>
      <ul>
        <li>
          Godfat의{" "}
          <a href="https://bc-seek.godfat.org/seek">시드 파인더</a>를 대신하는
          도구로, <strong>사용자의 브라우저 안에서</strong> 실행됩니다.
          <ul>
            <li>
              내 기기의 자원으로 실행되므로 대기열에서 기다릴 필요가 없습니다.
            </li>
            <li>
              대신 실행되는 동안 기기가 크게 느려집니다.
            </li>
          </ul>
        </li>
        <li>
          시드 찾기에서 가장 어려운 부분은 각 배너의 데이터와 유닛 목록을
          확보하고 최신으로 유지하는 것입니다.
          <ul>
            <li>
              구현을 쉽게 하기 위해, Godfat이 공들여 정리한 배너 확률과 유닛
              목록을 그대로 활용합니다.
            </li>
            <li>
              따라서 이 작업의 공로는 Godfat에게 있습니다. 이 사이트를 만드는
              일은 그에 비하면 아주 간단했습니다.
            </li>
          </ul>
        </li>
      </ul>
      <Typography variant="h6">사용 방법</Typography>
      <Typography variant="body1" style={{ marginBottom: "12px" }}>
        <ul>
          <li>배너에서 8~10회 뽑기를 합니다.</li>
          <li>
            Godfat의{" "}
            <a href="https://bc.godfat.org/?seed=1&details=true">
              시드 추적 웹사이트
            </a>
            로 이동해서 뽑은 배너를 선택합니다.
          </li>
          <li>
            <strong>이 단계에서는 시드가 필요 없습니다.</strong>
          </li>
          <li>
            <strong>
              아래 이미지에 시드가 보이지만 임의의 예시일 뿐입니다.{" "}
              <a href="https://bc.godfat.org/?seed=1&details=true">이 링크</a>
              로 이동해서 아래 안내를 따르세요.
            </strong>
          </li>
          <li>
            <img
              src={GodfatExampleImage}
              style={{ maxWidth: "100%", maxHeight: "400px" }}
            />
          </li>
          <li>
            <span style={{ border: "3px solid #22B14C" }}>뽑은 배너</span>를
            선택합니다.
          </li>
          <li>
            <span style={{ border: "3px solid red" }}>Details</span> 체크박스가
            꺼져 있다면 체크해서 자세한{" "}
            <span style={{ border: "3px solid #00A2E8" }}>확률 정보</span>를
            표시한 뒤, 그 내용을 전부 복사해서 아래 입력란에 붙여넣습니다.
          </li>
          <li>
            제대로 분석되면 평소처럼 유닛을 입력하고 시드를 추적할 수
            있습니다.
          </li>
        </ul>
      </Typography>
      <Typography variant="h6">데이터 분석</Typography>

      <textarea
        style={{ width: "100%", height: "10rem", resize: "none" }}
        placeholder={`복사한 정보를 여기에 붙여넣은 뒤 아래의 "분석" 버튼을 클릭하세요.`}
        onChange={(event) => setDataToParse(event.target.value)}
      />
      <div
        style={{ display: "flex", flexDirection: "row", marginBottom: "12px" }}
      >
        <button
          type="button"
          onClick={() => {
            try {
              const parsedData = parseBannerData(dataToParse);
              setBannerData(parsedData);
              setUserRolls([]);
            } catch (e) {
              console.log(e);
              alert("배너 데이터를 제대로 분석하지 못했습니다 :(");
            }
          }}
        >
          분석
        </button>
        {hasBannerData && (
          <Typography variant="body1" style={{ marginLeft: "8px" }}>
            분석 완료! 아래로 스크롤하세요...
          </Typography>
        )}
      </div>

      {hasBannerData && (
        <>
          <Typography variant="h6">시드 찾기</Typography>
          <Typography variant="subtitle2">확정 뽑기인가요?</Typography>
          <label>
            <input
              type="checkbox"
              checked={guaranteed}
              onClick={(event) => {
                setGuaranteed((event.target as HTMLInputElement).checked);
              }}
            />
            &nbsp;<strong>울슈레 확정 이벤트</strong>에서 뽑았다면
            체크하세요.
          </label>
          <Typography variant="subtitle2">뽑기 결과</Typography>
          {guaranteed && (
            <div>
              확정 뽑기를 했으므로, <strong>확정 울슈레 이전에</strong> 받은
              고양이 10마리를 입력하세요.
            </div>
          )}
          <ChipList>
            {userRolls.length === 0 ? (
              <span style={{ color: "#777" }}>
                아래 목록에서 뽑은 캐릭터를 누르면 순서대로 추가됩니다. (최대{" "}
                {MAX_ROLLS}회)
              </span>
            ) : (
              userRolls.map((unit, i) => (
                <RollChip key={i}>
                  <span>
                    {i + 1}. {unitKo(unit)}
                  </span>
                  <button
                    type="button"
                    title="삭제"
                    onClick={() => removeRollAt(i)}
                  >
                    ×
                  </button>
                </RollChip>
              ))
            )}
          </ChipList>
          {userRolls.length > 0 && (
            <div style={{ marginBottom: "8px", display: "flex", gap: "6px" }}>
              <button
                type="button"
                onClick={() =>
                  setUserRolls((prevRolls) => prevRolls.slice(0, -1))
                }
              >
                마지막 지우기
              </button>
              <button type="button" onClick={() => setUserRolls([])}>
                전체 초기화
              </button>
            </div>
          )}
          <UnitBox>
            <div style={{ marginBottom: "8px" }}>
              <input
                type="text"
                placeholder="캐릭터 이름으로 검색"
                style={{ width: "100%", maxWidth: "300px", padding: "4px 6px" }}
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
              />
            </div>
            {bannerData!.pools.map((pool, poolIndex) => {
              const units = Array.from(new Set(pool.units)).filter(
                matchesSearch
              );
              if (units.length === 0) {
                return null;
              }
              return (
                <div key={poolIndex}>
                  <Typography variant="subtitle2">
                    {RARITY_LABELS[bannerData!.rarityNames[poolIndex]] ??
                      bannerData!.rarityNames[poolIndex]}
                  </Typography>
                  <UnitGrid>
                    {units.map((unit) => (
                      <UnitButton
                        key={unit}
                        type="button"
                        disabled={userRolls.length >= MAX_ROLLS}
                        onClick={() => addRoll(unit)}
                      >
                        {unitKo(unit)}
                      </UnitButton>
                    ))}
                  </UnitGrid>
                </div>
              );
            })}
          </UnitBox>
          <Typography variant="subtitle2">시작</Typography>
          <button
            type="button"
            onClick={onClick}
            disabled={userRolls.length === 0 || isSearching}
          >
            검색 시작
          </button>
          {(isSearching || startedAndFinishedSearching) && (
            <>
              <Typography variant="h6">결과</Typography>
              <FinderResultsRare
                guaranteed={guaranteed}
                workerProgresses={progresses}
                seedsFound={seedsFound}
                isSearching={isSearching}
                bannerData={bannerData!}
                numPulls={userRolls.length}
                firstRoll={userRolls[0]}
              />
            </>
          )}
        </>
      )}
    </>
  );
};

export default RarePage;
