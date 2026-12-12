import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

type AdminStatCardProps = {
  label: string;
  value: React.ReactNode;
  description?: string;
  icon?: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  color?: string;
  borderColor?: string;
  watermarkColor?: string;
};

export function AdminStatCard({
  label,
  value,
  description,
  icon: Icon,
  color = '#F97316',
  borderColor = '#FDECC8',
  watermarkColor = '#FFF4D8',
}: AdminStatCardProps) {
  return (
    <View
      className="relative mb-3 h-[118px] w-[49%] justify-center overflow-hidden rounded-[16px] border bg-white pl-3 pr-2 shadow-sm elevation-[3]"
      style={{ borderColor }}>
      <View
        className="absolute left-0 top-[16px] h-[86px] w-[4px] rounded-r-full"
        style={{ backgroundColor: color }}
      />
      {Icon ? (
        <View className="absolute bottom-1 right-1">
          <Icon size={48} color={watermarkColor} />
        </View>
      ) : null}
      <View className="flex-row items-center">
        {Icon ? (
          <View
            className="h-[48px] w-[48px] items-center justify-center rounded-[12px] shadow-sm elevation-[3]"
            style={{ backgroundColor: color }}>
            <Icon size={23} color="#FFFFFF" strokeWidth={2.5} />
          </View>
        ) : (
          <View
            className="h-[48px] w-[48px] items-center justify-center rounded-[12px] shadow-sm elevation-[3]"
            style={{ backgroundColor: color }}>
            <Text className="text-[17px] font-black text-white">
              {label.charAt(0)}
            </Text>
          </View>
        )}
        <View className="ml-3 flex-1">
          <Text numberOfLines={2} className="text-[13px] font-bold text-[#17191C]">
            {label}
          </Text>
          {typeof value === 'number' || typeof value === 'string' ? (
            <Text
              numberOfLines={1}
              className="text-[24px] font-black leading-[29px] text-[#17191C]"
            >
              {value}
            </Text>
          ) : (
            value
          )}
          {description ? (
            <Text numberOfLines={2} className="text-[10px] text-[#64748B]">
              {description}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function AdminSkeletonBlock({
  width = '100%',
  height = 12,
  radius = 6,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
}) {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1100,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);

  const translateX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-180, 180],
  });

  return (
    <View style={[styles.block, { width, height, borderRadius: radius }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.shimmer,
          {
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
}

export function AdminMetricSkeletons({ count = 4, compact = false }: { count?: number; compact?: boolean }) {
  return (
    <View className={compact ? 'flex-row' : 'mb-4 flex-row flex-wrap justify-between'}>
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          className={
            compact
              ? 'mr-3 h-[118px] w-[190px] rounded-[16px] border border-[#ECE8DF] bg-white p-3'
              : 'mb-3 h-[118px] w-[49%] rounded-[16px] border border-[#ECE8DF] bg-white p-3'
          }>
          <View className="flex-row items-center">
            <AdminSkeletonBlock width={48} height={48} radius={12} />
            <View className="ml-3 flex-1">
              <AdminSkeletonBlock width="80%" height={11} />
              <View className="mt-2">
                <AdminSkeletonBlock width={52} height={24} radius={5} />
              </View>
              <View className="mt-2">
                <AdminSkeletonBlock width="65%" height={9} />
              </View>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function AdminListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          className="mb-3 flex-row items-center rounded-[14px] border border-[#EDF2F4] bg-white p-3">
          <AdminSkeletonBlock width={42} height={42} radius={12} />
          <View className="ml-3 flex-1">
            <AdminSkeletonBlock width="58%" height={12} />
            <View className="mt-2">
              <AdminSkeletonBlock width="82%" height={9} />
            </View>
          </View>
          <View className="ml-3 items-end">
            <AdminSkeletonBlock width={54} height={11} />
            <View className="mt-2">
              <AdminSkeletonBlock width={42} height={16} radius={8} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function AdminCatalogSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View className="flex-row flex-wrap justify-between">
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          className="mb-4 w-[48%] overflow-hidden rounded-[18px] border border-[#ECE8DF] bg-white">
          <AdminSkeletonBlock height={150} radius={0} />
          <View className="p-3">
            <AdminSkeletonBlock width="75%" height={12} />
            <View className="mt-2">
              <AdminSkeletonBlock width="42%" height={9} />
            </View>
            <View className="mt-3 flex-row items-center justify-between">
              <AdminSkeletonBlock width={70} height={16} />
              <AdminSkeletonBlock width={32} height={32} radius={16} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    backgroundColor: '#E8EDEF',
    overflow: 'hidden',
  },
  shimmer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: '55%',
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
});
