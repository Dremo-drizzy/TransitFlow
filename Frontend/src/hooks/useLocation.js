import { useQuery } from "@tanstack/react-query";
import { searchLocations } from "../apis/api";
import { useDebounce } from "./useDebounce";
import { useRegion } from "../context/useRegion";

export const useLocations = (query) => {
  const debouncedQuery = useDebounce(query?.trim() || "", 300);
  // Stations in the country the app is showing, nearest the city first.
  const { region, city } = useRegion();
  const near = { lat: city.center[0], lon: city.center[1] };

  return useQuery({
    queryKey: ["locations", debouncedQuery, region.id, city.id],
    queryFn: () => searchLocations(debouncedQuery, { region: region.id, near }),
    enabled: debouncedQuery.length >= 2,
    staleTime: 5 * 60 * 1000,
  });
};
