'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useGLTF, useProgress, useTexture } from '@react-three/drei'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import * as THREE from 'three'

const VOLVO_URL = '/models/tranziran/volvo/volvo-fh12-tractor-clean.glb'
const TRAILER_URL = '/models/tranziran/trailer/flatbedtrailer.fbx'
const TRAILER_RESOURCE_PATH = '/models/tranziran/trailer/'

const CONTAINER_LENGTH = 12.19
const TRAILER_LENGTH = CONTAINER_LENGTH
const CONTAINER_HEIGHT = 2.59
const CONTAINER_WIDTH = 2.44

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(media.matches)

    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  return reduced
}

function useDesktopScene() {
  const [desktop, setDesktop] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)')
    const sync = () => setDesktop(media.matches)

    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  return desktop
}

function configureMeshes(root: THREE.Object3D) {
  root.traverse((child) => {
    const nodeName = child.name.toLowerCase()

    if (
      nodeName.includes('wsc') ||
      nodeName.startsWith('text') ||
      nodeName.includes('logo_wsc')
    ) {
      child.visible = false
      return
    }

    if (!(child instanceof THREE.Mesh)) return

    child.castShadow = false
    child.receiveShadow = true
    child.frustumCulled = true

    const sourceMaterials = Array.isArray(child.material)
      ? child.material
      : [child.material]

    const nextMaterials = sourceMaterials.map((source) => {
      if (!(source instanceof THREE.MeshStandardMaterial)) {
        return source
      }

      const material = source.clone()
      const materialName = material.name.toLowerCase()
      const meshName = child.name.toLowerCase()
      const originalColor = material.color.clone()

      const greenDominant =
        originalColor.g > originalColor.r * 1.08 &&
        originalColor.g > originalColor.b * 1.08

      const isCabPaint =
        greenDominant ||
        materialName.includes('cab') ||
        materialName.includes('paint') ||
        materialName.includes('body') ||
        meshName.includes('cab') ||
        meshName.includes('body')

      const isFrame =
        materialName.includes('chassis') ||
        materialName.includes('frame') ||
        meshName.includes('chassis') ||
        meshName.includes('frame')

      if (isCabPaint && !isFrame) {
        material.map = null
        material.color.set('#f4f7fb')
        material.metalness = 0.24
        material.roughness = 0.30
      }

      if (isFrame) {
        material.map = null
        material.color.set('#123f8d')
        material.metalness = 0.42
        material.roughness = 0.37
      }

      material.envMapIntensity = 0.58
      material.needsUpdate = true

      return material
    })

    child.material = Array.isArray(child.material)
      ? nextMaterials
      : nextMaterials[0]
  })
}

function configureTrailerMaterials(root: THREE.Object3D) {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return

    child.castShadow = false
    child.receiveShadow = true
    child.frustumCulled = true

    const sourceMaterials = Array.isArray(child.material)
      ? child.material
      : [child.material]

    const nextMaterials = sourceMaterials.map((source) => {
      if (!(source instanceof THREE.MeshStandardMaterial)) {
        return source
      }

      const material = source.clone()

      if (material.map) {
        material.map.colorSpace = THREE.SRGBColorSpace
        material.map.needsUpdate = true
      }

      if (material.normalMap) {
        material.normalMap.colorSpace = THREE.NoColorSpace
        material.normalMap.needsUpdate = true
      }

      if (material.roughnessMap) {
        material.roughnessMap.colorSpace = THREE.NoColorSpace
        material.roughnessMap.needsUpdate = true
      }

      if (material.metalnessMap) {
        material.metalnessMap.colorSpace = THREE.NoColorSpace
        material.metalnessMap.needsUpdate = true
      }

      const name = material.name.toLowerCase()
      const meshName = child.name.toLowerCase()

      const likelyTire =
        name.includes('tire') ||
        name.includes('tyre') ||
        name.includes('rubber') ||
        meshName.includes('tire') ||
        meshName.includes('tyre') ||
        meshName.includes('wheel')

      if (!likelyTire) {
        material.color.multiply(new THREE.Color('#e7eef8'))
        material.envMapIntensity = 0.78
      }

      material.needsUpdate = true
      return material
    })

    child.material = Array.isArray(child.material)
      ? nextMaterials
      : nextMaterials[0]
  })
}

function normalizeTrailer(root: THREE.Object3D) {
  root.position.set(0, 0, 0)
  root.rotation.set(0, 0, 0)
  root.scale.setScalar(1)
  root.updateMatrixWorld(true)

  let bounds = new THREE.Box3().setFromObject(root)
  let size = bounds.getSize(new THREE.Vector3())

  if (size.z > size.x) {
    root.rotation.y = Math.PI / 2
    root.updateMatrixWorld(true)
    bounds = new THREE.Box3().setFromObject(root)
    size = bounds.getSize(new THREE.Vector3())
  }

  const scale = size.x > 0 ? TRAILER_LENGTH / size.x : 1
  root.scale.setScalar(scale)
  root.updateMatrixWorld(true)

  bounds = new THREE.Box3().setFromObject(root)
  const center = bounds.getCenter(new THREE.Vector3())

  root.position.x -= center.x
  root.position.z -= center.z
  root.position.y -= bounds.min.y
  root.updateMatrixWorld(true)
}

function useBrandTexture(path: string) {
  const sourceTexture = useTexture(path)

  const texture = useMemo(() => {
    const clonedTexture = sourceTexture.clone()

    clonedTexture.colorSpace = THREE.SRGBColorSpace
    clonedTexture.anisotropy = 8
    clonedTexture.needsUpdate = true

    return clonedTexture
  }, [sourceTexture])

  return texture
}

function CabBrand() {
  const logoFull =
    useBrandTexture(
      '/branding/logo-tranziran.png'
    )

  const logoTRZ =
    useBrandTexture(
      '/branding/logo-trz.png'
    )

  const fullImage =
    logoFull.image as {
      width?: number
      height?: number
      naturalWidth?: number
      naturalHeight?: number
    }

  const trzImage =
    logoTRZ.image as {
      width?: number
      height?: number
      naturalWidth?: number
      naturalHeight?: number
    }

  const fullAspect =
    (fullImage.naturalWidth ||
      fullImage.width ||
      1) /
    (fullImage.naturalHeight ||
      fullImage.height ||
      1)

  const trzAspect =
    (trzImage.naturalWidth ||
      trzImage.width ||
      1) /
    (trzImage.naturalHeight ||
      trzImage.height ||
      1)

  /*
    Logo principal:
    grande o suficiente para a lateral
    realmente ler como Tranziran.
  */
  const mainLogoHeight = 0.44

  const mainLogoWidth =
    Math.min(
      2.45,
      mainLogoHeight *
        fullAspect
    )

  /*
    Logo TRZ secundario.
  */
  const trzHeight = 0.24

  const trzWidth =
    trzHeight *
    trzAspect

  const renderSide = (
    z: number,
    faceRotation: number,
    depthDirection: number
  ) => {
    const surface =
      depthDirection * 0.006

    /*
      O sentido da inclinacao muda
      entre os dois lados do cavalo.
    */
    const diagonal =
      depthDirection > 0
        ? -0.31
        : 0.31

    return (
      <group key={z}>
        {/*
          ==================================================
          FAIXA SUPERIOR AZUL
          Referencia: envelopamento real acima/lateral
          ==================================================
        */}

        <mesh
          position={[
            -0.35,
            2.72,
            z + surface,
          ]}
          rotation={[
            0,
            faceRotation,
            diagonal,
          ]}
          renderOrder={50}
        >
          <planeGeometry
            args={[
              2.18,
              0.24,
            ]}
          />

          <meshBasicMaterial
            color="#172c6c"
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-10}
          />
        </mesh>

        {/*
          Recorte vermelho superior
        */}

        <mesh
          position={[
            -0.22,
            2.56,
            z + surface * 2,
          ]}
          rotation={[
            0,
            faceRotation,
            diagonal,
          ]}
          renderOrder={51}
        >
          <planeGeometry
            args={[
              2.05,
              0.105,
            ]}
          />

          <meshBasicMaterial
            color="#d7193f"
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-11}
          />
        </mesh>

        {/*
          ==================================================
          GRANDE DIAGONAL AZUL
          Esta e a faixa que da a identidade do
          caminhao real.
          ==================================================
        */}

        <mesh
          position={[
            -0.08,
            1.48,
            z + surface,
          ]}
          rotation={[
            0,
            faceRotation,
            diagonal,
          ]}
          renderOrder={52}
        >
          <planeGeometry
            args={[
              3.02,
              0.49,
            ]}
          />

          <meshBasicMaterial
            color="#172c6c"
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-12}
          />
        </mesh>

        {/*
          Faixa vermelha principal
        */}

        <mesh
          position={[
            0.02,
            1.70,
            z + surface * 2,
          ]}
          rotation={[
            0,
            faceRotation,
            diagonal,
          ]}
          renderOrder={53}
        >
          <planeGeometry
            args={[
              2.84,
              0.145,
            ]}
          />

          <meshBasicMaterial
            color="#d7193f"
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-13}
          />
        </mesh>

        {/*
          Segunda linha branca de separacao.
          O proprio corpo branco aparece entre as
          faixas, reproduzindo a livery real.
        */}

        <mesh
          position={[
            0.10,
            1.91,
            z + surface * 2,
          ]}
          rotation={[
            0,
            faceRotation,
            diagonal,
          ]}
          renderOrder={54}
        >
          <planeGeometry
            args={[
              2.62,
              0.055,
            ]}
          />

          <meshBasicMaterial
            color="#f7f8fa"
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-14}
          />
        </mesh>

        {/*
          ==================================================
          LOGO TRANZIRAN PRINCIPAL
          ==================================================
        */}

        <mesh
          position={[
            -0.53,
            2.12,
            z + surface * 4,
          ]}
          rotation={[
            0,
            faceRotation,
            0,
          ]}
          renderOrder={60}
        >
          <planeGeometry
            args={[
              mainLogoWidth,
              mainLogoHeight,
            ]}
          />

          <meshBasicMaterial
            map={logoFull}
            transparent
            alphaTest={0.025}
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-20}
          />
        </mesh>

        {/*
          ==================================================
          TRZ SECUNDARIO
          Posicionado mais proximo da porta,
          como assinatura adicional.
          ==================================================
        */}

        <mesh
          position={[
            -1.00,
            2.47,
            z + surface * 5,
          ]}
          rotation={[
            0,
            faceRotation,
            0,
          ]}
          renderOrder={61}
        >
          <planeGeometry
            args={[
              trzWidth,
              trzHeight,
            ]}
          />

          <meshBasicMaterial
            map={logoTRZ}
            transparent
            alphaTest={0.025}
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-21}
          />
        </mesh>

        {/*
          ==================================================
          SAIA INFERIOR
          O caminhao real tambem leva vermelho/azul
          na parte baixa.
          ==================================================
        */}

        <mesh
          position={[
            0.16,
            0.67,
            z + surface,
          ]}
          rotation={[
            0,
            faceRotation,
            diagonal * 0.70,
          ]}
          renderOrder={55}
        >
          <planeGeometry
            args={[
              2.55,
              0.28,
            ]}
          />

          <meshBasicMaterial
            color="#172c6c"
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-15}
          />
        </mesh>

        <mesh
          position={[
            0.20,
            0.81,
            z + surface * 2,
          ]}
          rotation={[
            0,
            faceRotation,
            diagonal * 0.70,
          ]}
          renderOrder={56}
        >
          <planeGeometry
            args={[
              2.38,
              0.095,
            ]}
          />

          <meshBasicMaterial
            color="#d7193f"
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-16}
          />
        </mesh>

        {/*
          Segundo filete branco para dar
          a leitura de envelopamento da foto real.
        */}

        <mesh
          position={[
            0.17,
            0.91,
            z + surface * 3,
          ]}
          rotation={[
            0,
            faceRotation,
            diagonal * 0.70,
          ]}
          renderOrder={57}
        >
          <planeGeometry
            args={[
              2.28,
              0.045,
            ]}
          />

          <meshBasicMaterial
            color="#f7f8fa"
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-17}
          />
        </mesh>
      </group>
    )
  }

  return (
    <>
      {renderSide(
        -1.761,
        Math.PI,
        -1
      )}

      {renderSide(
        1.761,
        0,
        1
      )}
    </>
  )
}

function VolvoTractor() {
  const gltf = useGLTF(VOLVO_URL)

  const model = useMemo(() => {
    const clone = gltf.scene.clone(true)
    configureMeshes(clone)
    return clone
  }, [gltf.scene])

  return (
    <group rotation={[0, Math.PI, 0]}>
      <primitive object={model} />
      <CabBrand />
    </group>
  )
}

function ContainerBrand() {
  const texture =
    useBrandTexture(
      '/branding/logo-tranziran.png'
    )

  const image =
    texture.image as {
      width?: number
      height?: number
      naturalWidth?: number
      naturalHeight?: number
    }

  const originalWidth =
    image.naturalWidth ||
    image.width ||
    1

  const originalHeight =
    image.naturalHeight ||
    image.height ||
    1

  const aspect =
    originalWidth / originalHeight

  const desiredHeight = 1.42

  const desiredWidth =
    Math.min(
      8.1,
      desiredHeight * aspect
    )

  return (
    <>
      <mesh
        position={[
          0,
          0.08,
          CONTAINER_WIDTH / 2 +
            0.034,
        ]}
        renderOrder={30}
      >
        <planeGeometry
          args={[
            desiredWidth,
            desiredHeight,
          ]}
        />

        <meshBasicMaterial
          map={texture}
          transparent
          alphaTest={0.025}
          toneMapped={false}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-8}
        />
      </mesh>

      <mesh
        position={[
          0,
          0.08,
          -(
            CONTAINER_WIDTH / 2 +
            0.034
          ),
        ]}
        rotation={[0, Math.PI, 0]}
        renderOrder={30}
      >
        <planeGeometry
          args={[
            desiredWidth,
            desiredHeight,
          ]}
        />

        <meshBasicMaterial
          map={texture}
          transparent
          alphaTest={0.025}
          toneMapped={false}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-8}
        />
      </mesh>
    </>
  )
}

function createContainerSurfaceTexture() {
  const canvas =
    document.createElement('canvas')

  canvas.width = 1600
  canvas.height = 640

  const context =
    canvas.getContext('2d')

  if (!context) {
    return new THREE.CanvasTexture(
      canvas
    )
  }

  /*
    Cor base:
    cinza quente industrial.

    Contrasta com:
    - azul Tranziran
    - vermelho
    - branco do logo
  */
  context.fillStyle = '#9ca09b'

  context.fillRect(
    0,
    0,
    canvas.width,
    canvas.height
  )

  // -----------------------------------------------
  // degradacao natural da pintura
  // -----------------------------------------------

  const baseGradient =
    context.createLinearGradient(
      0,
      0,
      0,
      canvas.height
    )

  baseGradient.addColorStop(
    0,
    'rgba(225,226,220,0.18)'
  )

  baseGradient.addColorStop(
    0.48,
    'rgba(190,193,188,0.02)'
  )

  baseGradient.addColorStop(
    1,
    'rgba(49,53,51,0.23)'
  )

  context.fillStyle = baseGradient

  context.fillRect(
    0,
    0,
    canvas.width,
    canvas.height
  )

  // -----------------------------------------------
  // areas de pintura irregular
  // -----------------------------------------------

  const fadedPanels = [
    [65, 160, 130, 300],
    [280, 90, 96, 410],
    [506, 145, 120, 320],
    [782, 75, 105, 430],
    [1014, 138, 125, 340],
    [1288, 96, 105, 395],
    [1470, 130, 80, 330],
  ] as const

  fadedPanels.forEach(
    ([x, y, width, height], index) => {
      context.fillStyle =
        index % 2 === 0
          ? 'rgba(255,255,255,0.035)'
          : 'rgba(35,39,37,0.035)'

      context.fillRect(
        x,
        y,
        width,
        height
      )
    }
  )

  // -----------------------------------------------
  // escorridos
  // -----------------------------------------------

  const streaks = [
    [92, 54, 3, 320],
    [185, 112, 2, 245],
    [327, 66, 4, 365],
    [451, 128, 2, 270],
    [578, 48, 3, 400],
    [704, 98, 2, 310],
    [846, 58, 4, 378],
    [974, 126, 2, 245],
    [1097, 62, 3, 350],
    [1224, 103, 2, 285],
    [1364, 54, 4, 390],
    [1502, 118, 2, 260],
  ] as const

  streaks.forEach(
    ([x, y, width, height], index) => {
      context.fillStyle =
        index % 3 === 0
          ? 'rgba(74,61,50,0.13)'
          : 'rgba(48,53,50,0.075)'

      context.fillRect(
        x,
        y,
        width,
        height
      )
    }
  )

  // -----------------------------------------------
  // oxidacao concentrada em bordas e pontos
  // -----------------------------------------------

  const rustPoints = [
    [38, 38, 21],
    [138, 590, 13],
    [274, 48, 10],
    [422, 582, 15],
    [592, 40, 13],
    [739, 596, 17],
    [912, 52, 11],
    [1078, 585, 14],
    [1246, 44, 16],
    [1422, 592, 13],
    [1561, 52, 18],
  ] as const

  rustPoints.forEach(
    ([x, y, radius], index) => {
      const rust =
        context.createRadialGradient(
          x,
          y,
          0,
          x,
          y,
          radius
        )

      rust.addColorStop(
        0,
        index % 2 === 0
          ? 'rgba(108,47,24,0.36)'
          : 'rgba(128,61,29,0.32)'
      )

      rust.addColorStop(
        0.42,
        'rgba(110,62,35,0.20)'
      )

      rust.addColorStop(
        1,
        'rgba(110,62,35,0)'
      )

      context.fillStyle = rust

      context.beginPath()

      context.arc(
        x,
        y,
        radius,
        0,
        Math.PI * 2
      )

      context.fill()
    }
  )

  // desgaste superior
  context.fillStyle =
    'rgba(93,61,41,0.15)'

  context.fillRect(
    0,
    8,
    canvas.width,
    13
  )

  // sujeira / ferrugem inferior
  context.fillStyle =
    'rgba(81,55,39,0.23)'

  context.fillRect(
    0,
    canvas.height - 28,
    canvas.width,
    20
  )

  const texture =
    new THREE.CanvasTexture(
      canvas
    )

  texture.colorSpace =
    THREE.SRGBColorSpace

  texture.anisotropy = 8
  texture.needsUpdate = true

  return texture
}
function Container3D({
  deckTop,
}: {
  deckTop: number
}) {
  const surface = useMemo(
    () =>
      createContainerSurfaceTexture(),
    []
  )

  const ribs = useMemo(
    () =>
      Array.from(
        { length: 25 },
        (_, index) =>
          -5.81 +
          index * 0.484
      ),
    []
  )

  const y =
    deckTop +
    CONTAINER_HEIGHT / 2 +
    0.035

  const halfLength =
    CONTAINER_LENGTH / 2

  const halfHeight =
    CONTAINER_HEIGHT / 2

  const halfWidth =
    CONTAINER_WIDTH / 2

  return (
    <group position={[0, y, 0]}>
      {/* corpo */}
      <mesh receiveShadow>
        <boxGeometry
          args={[
            CONTAINER_LENGTH,
            CONTAINER_HEIGHT,
            CONTAINER_WIDTH,
          ]}
        />

        <meshStandardMaterial
          map={surface}
          color="#ffffff"
          roughness={0.93}
          metalness={0.05}
        />
      </mesh>

      {/* chapas corrugadas */}
      {ribs.map((x) => (
        <group key={x}>
          <mesh
            position={[
              x,
              0,
              halfWidth + 0.012,
            ]}
          >
            <boxGeometry
              args={[
                0.052,
                2.40,
                0.026,
              ]}
            />

            <meshStandardMaterial
              color="#767b77"
              roughness={0.92}
              metalness={0.12}
            />
          </mesh>

          <mesh
            position={[
              x,
              0,
              -(halfWidth + 0.012),
            ]}
          >
            <boxGeometry
              args={[
                0.052,
                2.40,
                0.026,
              ]}
            />

            <meshStandardMaterial
              color="#767b77"
              roughness={0.92}
              metalness={0.12}
            />
          </mesh>
        </group>
      ))}

      {/* travessa superior */}
      <mesh
        position={[
          0,
          halfHeight - 0.055,
          halfWidth + 0.035,
        ]}
      >
        <boxGeometry
          args={[
            CONTAINER_LENGTH,
            0.11,
            0.07,
          ]}
        />

        <meshStandardMaterial
          color="#676c68"
          roughness={0.78}
          metalness={0.22}
        />
      </mesh>

      {/* travessa inferior */}
      <mesh
        position={[
          0,
          -halfHeight + 0.065,
          halfWidth + 0.035,
        ]}
      >
        <boxGeometry
          args={[
            CONTAINER_LENGTH,
            0.13,
            0.07,
          ]}
        />

        <meshStandardMaterial
          color="#606561"
          roughness={0.79}
          metalness={0.24}
        />
      </mesh>

      {/* montante dianteiro */}
      <mesh
        position={[
          halfLength - 0.07,
          0,
          halfWidth + 0.038,
        ]}
      >
        <boxGeometry
          args={[
            0.14,
            CONTAINER_HEIGHT,
            0.08,
          ]}
        />

        <meshStandardMaterial
          color="#626763"
          roughness={0.76}
          metalness={0.25}
        />
      </mesh>

      {/* montante traseiro */}
      <mesh
        position={[
          -halfLength + 0.07,
          0,
          halfWidth + 0.038,
        ]}
      >
        <boxGeometry
          args={[
            0.14,
            CONTAINER_HEIGHT,
            0.08,
          ]}
        />

        <meshStandardMaterial
          color="#626763"
          roughness={0.76}
          metalness={0.25}
        />
      </mesh>

      {/* identidade oficial */}
      <ContainerBrand />
    </group>
  )
}

function FlatbedWithContainer() {
  const fbx = useLoader(FBXLoader, TRAILER_URL, (loader) => {
    loader.setResourcePath(TRAILER_RESOURCE_PATH)
  })

  const { model, deckTop } = useMemo(() => {
    const clone = fbx.clone(true)
    configureTrailerMaterials(clone)
    normalizeTrailer(clone)

    const bounds = new THREE.Box3().setFromObject(clone)

    return {
      model: clone,
      deckTop: bounds.max.y,
    }
  }, [fbx])

  return (
    <group>
      <primitive object={model} />

      <mesh position={[0, deckTop - 0.11, 1.30]}>
        <boxGeometry args={[TRAILER_LENGTH - 0.24, 0.11, 0.045]} />
        <meshStandardMaterial
          color="#123f8d"
          roughness={0.40}
          metalness={0.48}
        />
      </mesh>

      <mesh position={[0, deckTop + 0.005, 1.325]}>
        <boxGeometry args={[TRAILER_LENGTH - 0.30, 0.045, 0.035]} />
        <meshStandardMaterial
          color="#d9233f"
          roughness={0.36}
          metalness={0.38}
        />
      </mesh>

      <Container3D deckTop={deckTop} />
    </group>
  )
}

function Road() {
  const dashes = useMemo(
    () => Array.from({ length: 24 }, (_, index) => -55 + index * 5),
    []
  )

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[120, 14]} />
        <meshStandardMaterial color="#111820" roughness={0.98} metalness={0} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.025, 4.8]}>
        <planeGeometry args={[120, 0.07]} />
        <meshBasicMaterial color="#d9e1e8" transparent opacity={0.5} />
      </mesh>

      {dashes.map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, -0.02, 2.7]}>
          <planeGeometry args={[2.4, 0.09]} />
          <meshBasicMaterial color="#e4e9ee" transparent opacity={0.36} />
        </mesh>
      ))}
    </group>
  )
}

function RigShadow() {
  return (
    <mesh
      position={[-0.6, 0.015, 0.05]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[11.3, 1.45, 1]}
    >
      <circleGeometry args={[1, 64]} />
      <meshBasicMaterial
        color="#000000"
        transparent
        opacity={0.24}
        depthWrite={false}
      />
    </mesh>
  )
}

function RealScaleRig({ reducedMotion }: { reducedMotion: boolean }) {
  const rig = useRef<THREE.Group>(null)

  useFrame((state) => {
    if (!rig.current || reducedMotion) return

    const t = state.clock.getElapsedTime()
    rig.current.position.x = Math.sin(t * 0.16) * 0.42
  })

  return (
    <group ref={rig}>
      <RigShadow />

      <group position={[-1.84, 0.15, 0]}>
        <FlatbedWithContainer />
      </group>

      <group position={[5.25, 0, 0]}>
        <VolvoTractor />
      </group>
    </group>
  )
}

function ResponsiveCamera() {
  const { camera, size } = useThree()

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return

    const verticalFov = THREE.MathUtils.degToRad(camera.fov)
    const aspect = Math.max(size.width / Math.max(size.height, 1), 0.1)
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect)

    const desiredWorldWidth = 22.5
    const distance = desiredWorldWidth / (2 * Math.tan(horizontalFov / 2))

    camera.position.set(0.5, 4.8, Math.max(distance, 24))
    camera.lookAt(0.2, 2.35, 0)
    camera.updateProjectionMatrix()
  }, [camera, size.width, size.height])

  return null
}

function Scene({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#eaf2ff', '#0a1119', 1.15]} />
      <directionalLight position={[8, 11, 12]} intensity={2.1} color="#ffffff" />
      <directionalLight position={[-10, 6, 8]} intensity={0.65} color="#a7c5f4" />

      <Road />
      <RealScaleRig reducedMotion={reducedMotion} />
      <ResponsiveCamera />
    </>
  )
}

function LoadingOverlay() {
  const { active, progress } = useProgress()

  if (!active) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-end p-6">
      <div className="rounded-xl border border-white/10 bg-[#07172f]/80 px-4 py-3 text-white backdrop-blur">
        <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-blue-100/70">
          Preparando cena 3D
        </div>

        <div className="mt-2 flex items-center gap-3">
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-blue-200/90 transition-[width]"
              style={{ width: `${Math.max(progress, 5)}%` }}
            />
          </div>

          <span className="text-xs text-blue-100/80">
            {Math.round(progress)}%
          </span>
        </div>
      </div>
    </div>
  )
}

export function LoginScene3D() {
  const desktop = useDesktopScene()
  const reducedMotion = useReducedMotion()

  if (!desktop) {
    return (
      <div className="absolute inset-0 bg-gradient-to-br from-[#103d83] via-[#0d2d64] to-[#07182e]" />
    )
  }

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-[#0b326f] via-[#0b2d63] to-[#071a39]" />
      <div className="absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-b from-[#0b2d63] via-[#09285a] to-[#06162f]" />

      <div className="absolute inset-x-0 bottom-0 h-[58%] overflow-hidden">
        <Canvas
          dpr={[1, 1.2]}
          camera={{
            position: [0.5, 4.8, 30],
            fov: 27,
            near: 0.1,
            far: 100,
          }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
          }}
          frameloop={reducedMotion ? 'demand' : 'always'}
        >
          <Suspense fallback={null}>
            <Scene reducedMotion={reducedMotion} />
          </Suspense>
        </Canvas>

        <LoadingOverlay />
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#06142b]/30 to-transparent" />
    </div>
  )
}

useGLTF.preload(VOLVO_URL)
